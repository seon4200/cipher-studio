import {
  instruccionesPara, MAX_CANDIDATAS_POR_LLAMADA, leerVeredictos, jsonDeRespuesta,
  type VerificacionImagenesInput, type VerificacionImagenesResult,
} from '../../shared/image-verification';
import { partirDataUrl } from './verificador-claude';

/**
 * EL VERIFICADOR VISUAL, CON DEEPSEEK.
 *
 * Misma pregunta y mismo contrato que los de Gemini, ChatGPT y Claude: se le muestran hasta ocho
 * miniaturas junto a la frase que se oye y puntua cada una de 0 a 10. La decision la sigue
 * calculando Cipher con `leerVeredictos`, que trata la respuesta como dato NO confiable.
 *
 * POR QUE EXISTE. La creencia "DeepSeek no ve imagenes" quedo desmentida el 22-10-2026 con sondas
 * directas a su API: acepta partes `image_url` (formato OpenAI), VALIDA la imagen en el servidor
 * (base64 corrupto responde 400) y distingue de verdad (4/4 en rojo/azul con posiciones
 * cruzadas). Con la pregunta real de Cipher y el lote de produccion de 8 miniaturas reales:
 *
 *     DeepSeek          3,5 s   contrato JSON a la primera, distractores a 0,
 *                               "es una cria, no el adulto", "camina, no descansa"
 *     Gemini flash-lite 4-6 s   sano; de 34 a 122 s con las cuentas degradadas
 *     ChatGPT           17 s    y agoto su credito tres veces
 *
 * Y el dia que lo motivo: Google rechazo 5 de las 9 claves de Gemini (401) y estrangulo las
 * vivas a 20 s por llamada trivial. Un verificador de pago, barato y de UNA cuenta es el plan B
 * que no depende de que Google amanezca de buenas.
 *
 * LO QUE CUESTA, MEDIDO el 23-10-2026 contra la API real con ocho miniaturas de Pixabay tal como
 * se mandan hoy: 5.836 tokens de entrada y 400 de salida por llamada. Un video como el de esa
 * noche hace 234 llamadas -- 193 del stock y 41 de visuales --, o sea 1,37 M de tokens de entrada:
 * $0,26 fuera de hora punta y $0,52 en punta. A 1.800 videos al mes, de $470 a $940.
 *
 * LAS HORAS IMPORTAN: fuera de punta se paga la MITAD. La punta es de 01:00 a 04:00 y de 06:00 a
 * 10:00 UTC, de lunes a viernes; en hora de John (UTC-5) eso es de 20:00 a 23:00 y de 01:00 a
 * 05:00. Fines de semana, todo barato.
 *
 * Y EL TAMAÑO DE LA MINIATURA ES LO QUE MAS PESA, con un suelo: las mismas ocho imagenes
 * reducidas a 512 px de ancho bajan de 5.836 a 1.596 tokens -- de $470 a $202 al mes -- y por
 * debajo de 512 px ya no bajan mas. Ademas, con el megabyte entero el modelo devuelve respuesta
 * VACIA una vez de cada tres (medido, 3 intentos por tamaño); a 512 px, ninguna. Ver
 * `MAX_MINIATURA` en `imagenes-escena.ts`, que hoy admite 1,8 MB por imagen.
 *
 * SIN RODAJA DE CUENTAS: una sola clave (`DEEPSEEK_API_KEY`). Si se queda sin saldo o la
 * rechazan, ese SI es un fallo definitivo y se declara con sus letras.
 */
/**
 * EL MODELO: `deepseek-flash`, QUE ES EL QUE EXISTE Y EL UNICO CON VISION.
 *
 * Antes aqui decia `deepseek-chat`, que ya NO figura en la lista oficial de DeepSeek: es un alias
 * retirado de la V3.2. MEDIDO el 23-10-2026 contra la API real: pedir `deepseek-chat` responde,
 * pero el campo `model` de la respuesta dice `deepseek-flash` -- te estan redirigiendo --, asi que
 * el precio ya es el de Flash y este cambio no ahorra un centimo. Lo que evita es depender de un
 * alias que puede dejar de responder cualquier dia.
 *
 * Y es el unico que sirve: de los dos modelos vigentes, `deepseek-v4-pro` NO acepta imagenes.
 *
 * COMPROBADO que ve: 4 de 4 en la prueba de colores cruzados (rojo/azul en las dos posiciones),
 * en 418-648 ms. Con ocho miniaturas reales, 1,3 s.
 *
 * `CIPHER_DEEPSEEK_MODELO_VISION` sigue mandando sobre esto, para probar otro sin tocar codigo.
 */
export const MODELO_VISION_DEEPSEEK = 'deepseek-flash';

/**
 * CUANTO SE LE DEJA ESCRIBIR AL VERIFICADOR: OCHO MIL, Y NO ES GENEROSIDAD.
 *
 * `deepseek-flash` RAZONA antes de contestar, y ese razonamiento sale del mismo presupuesto que
 * la respuesta. Si se acaba antes de llegar al JSON, la API devuelve 200 con el contenido VACIO
 * y `finish_reason: "length"`: desde fuera parece que el modelo no sabe contestar.
 *
 * MEDIDO el 23-10-2026 con ocho miniaturas reales, la misma tarea cuatro veces:
 *
 *     max_tokens    resultado              lo que de verdad escribio
 *        200        VACIO (cortado)                200
 *        600        VACIO (cortado)                600
 *      2.000        bien                         1.192
 *      4.000        bien                           840
 *      8.000        bien                         1.854
 *
 * Con 2.000 -- lo que habia aqui -- bastaba con que razonara un poco mas de la cuenta para que se
 * cortara, y eso TIRA EL PASE ENTERO: `verificadorSeguro` cuenta dos fallos seguidos y declara la
 * verificacion caida. Le paso a John ese mismo dia con un video de 48 escenas: "0 de 32 escenas
 * cubiertas" y "Faltan 13.267 segundos de recursos compatibles", con 2,00 USD de saldo intactos.
 *
 * Y SUBIRLO NO CUESTA NADA: la salida se paga por lo que se genera, no por el tope. Los 1.854
 * tokens del peor caso son 0,001 USD.
 */
const TOPE_SALIDA = 8_000;

const URL_DEEPSEEK = 'https://api.deepseek.com/chat/completions';
const REINTENTOS_429 = 3;

/**
 * CUANTAS VECES SE VUELVE A PREGUNTAR CUANDO LA RESPUESTA VIENE EN BLANCO.
 *
 * `deepseek-flash` razona antes de contestar, y A VECES SE QUEDA EN EL RAZONAMIENTO: termina con
 * `finish_reason: "stop"` -- no es un corte por longitud -- y el contenido llega VACIO. No es el
 * saldo, ni el tamaño de las imagenes, ni el modelo equivocado: se midieron las tres cosas y
 * ninguna lo explica.
 *
 * MEDIDO el 23-10-2026, doce llamadas seguidas con el prompt real y ocho miniaturas: CINCO
 * vinieron vacias, las doce con "stop". Y se distinguen por lo que escribieron antes de parar:
 *
 *     las vacias   374 - 478 tokens de salida
 *     las buenas   717 - 3.508
 *
 * Con un 40 % de fallo, que caigan DOS SEGUIDAS -- que es lo que `verificadorSeguro` cuenta para
 * declarar el verificador caido -- pasa una de cada seis veces. Por eso el pase de John se moria
 * una y otra vez con "0 de 48 escenas cubiertas" y el saldo intacto.
 *
 * Reintentar es barato y arregla el caso: una respuesta vacia gasta ~400 tokens de salida, o sea
 * 0,0002 USD. Con tres intentos, la probabilidad de que las tres salgan en blanco baja del 40 %
 * al 6 %; con el reintento de la escena siguiente por delante, el pase ya no se cae por esto.
 */
const REINTENTOS_VACIA = 3;

/**
 * PLAZO POR LLAMADA: nunca carga infinita. MEDIDO: 3,5 s el lote de 8; el plazo va MUY por encima
 * del peor exito visto, igual que en el verificador de Gemini (alli 180 s porque sus llamadas
 * buenas llegaron a 122 s; aqui lo peor medido son esos 3,5 s y se deja margen de sobra).
 */
export const PLAZO_VISION_DEEPSEEK_MS = 120_000;

/** La promesa, o PROVIDER_BUSY si vence el plazo. Mismo patron que el director y que Gemini. */
async function conPlazo<T>(tarea: Promise<T>, ms: number, escena: string): Promise<T> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      tarea,
      new Promise<never>((_, rechazar) => {
        reloj = setTimeout(() => rechazar(Object.assign(
          new Error(`DeepSeek no respondió en ${Math.round(ms / 1000)} s mirando las imágenes de ${escena}.`),
          { code: 'PROVIDER_BUSY' })), ms);
      }),
    ]);
  } finally { clearTimeout(reloj); }
}

/** Mismo vocabulario de codigos que los otros verificadores: `verificadorSeguro` decide con ellos. */
function codigoDe(estado: number, cuerpo: string): string {
  const m = cuerpo.toLowerCase();
  // El ESTADO manda; el texto del cuerpo solo desempata cuando el estado no dice nada. Un 500
  // cuyo cuerpo mencione "balance" sigue siendo un 500: culpar al saldo mandaria a mirar donde no es.
  if (estado === 401 || estado === 403) return 'AUTH_FAILED';
  // El 402 de DeepSeek es "sin saldo": no mejora reintentando, para la pasada con su motivo.
  if (estado === 402 || estado === 429) return 'USAGE_LIMIT';
  if (estado === 404) return 'MODEL_UNAVAILABLE';
  if (estado >= 500) return 'NETWORK';
  if (estado === 400) return /image|base64|multimodal/.test(m) ? 'IMAGE_UNSUPPORTED' : 'RESPONSE_INVALID';
  if (/api key|authentication/.test(m)) return 'AUTH_FAILED';
  if (/insufficient balance|rate limit|exceeded/.test(m)) return 'USAGE_LIMIT';
  return 'RESPONSE_INVALID';
}

const dormir = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

export interface OpcionesVerificadorDeepseek {
  apiKey?: string;
  modelo?: string;
  /** Para pruebas: sustituye a `fetch` y quita las esperas. */
  fetcher?: typeof fetch;
  plazoMs?: number;
  /** Para avisar de reintentos por limite. Nunca lleva la clave. */
  avisar?: (mensaje: string) => void;
}

export function crearVerificadorDeepseek(o: OpcionesVerificadorDeepseek = {}) {
  const modelo = o.modelo || process.env.CIPHER_DEEPSEEK_MODELO_VISION || MODELO_VISION_DEEPSEEK;
  const apiKey = o.apiKey ?? process.env.DEEPSEEK_API_KEY;
  if (!apiKey)
    throw Object.assign(new Error('Falta DEEPSEEK_API_KEY para verificar las imágenes con DeepSeek.'), { code: 'AUTH_FAILED' });
  const fetcher = o.fetcher ?? fetch;
  const plazoMs = o.plazoMs ?? PLAZO_VISION_DEEPSEEK_MS;

  return async function verificarConDeepseek(input: VerificacionImagenesInput): Promise<VerificacionImagenesResult> {
    const comenzado = Date.now();
    const evaluatedAt = new Date().toISOString();
    const { necesidad, candidatas } = input;
    if (!candidatas.length || candidatas.length > MAX_CANDIDATAS_POR_LLAMADA)
      throw Object.assign(new Error('La verificación visual no contiene candidatas válidas.'), { code: 'RESPONSE_INVALID' });

    // El MISMO contenido que reciben los otros verificadores, en el formato de partes de OpenAI.
    const contenido: unknown[] = [{ type: 'text', text: instruccionesPara(input.medio) }, { type: 'text', text: JSON.stringify({
      sceneId: necesidad.escenaId, frase: necesidad.frase, contextoAntes: necesidad.contextoAntes,
      contextoDespues: necesidad.contextoDespues, intencionDelDirector: necesidad.intencion,
      relacion: necesidad.relacion, consultaUsada: necesidad.consulta,
      ...(necesidad.debeMostrar ? { debeMostrarLiteralmente: necesidad.debeMostrar } : {}),
      idsAPuntuar: candidatas.map(c => c.id),
    }) }];
    for (const c of candidatas) {
      // Se comprueba que la imagen es legible ANTES de enviarla, como los demas verificadores; el
      // data URL se manda tal cual, que es lo que DeepSeek espera en `image_url`.
      if (!partirDataUrl(c.dataUrl))
        throw Object.assign(new Error('Una candidata no trae una imagen legible.'), { code: 'RESPONSE_INVALID' });
      contenido.push({ type: 'text', text: `Imagen ${c.id}. Fuente: ${c.fuente}. Título de la fuente (pista, puede ser errónea): ` +
        `${c.titulo || '(sin título)'}.${c.descripcion ? ' Descripción de la fuente: ' + c.descripcion : ''} La siguiente imagen es ${c.id}.` });
      contenido.push({ type: 'image_url', image_url: { url: c.dataUrl } });
    }

    let texto = '';
    /** Respuestas en blanco seguidas (ver REINTENTOS_VACIA); se cuentan aparte de los 429. */
    let enBlanco = 0;
    /** Si se agotan los 8000 tokens razonando (`finish_reason: "length"`), se reintenta una vez sin razonamiento largo. */
    let sinRazonamiento = false;
    // El contrato ya declaraba estos campos y nadie los rellenaba. Sin ellos no se puede comparar
    // lo que cuesta un verificador con lo que cuesta otro, que es lo que mide la posicion "los
    // dos" del interruptor (ver `verificador-los-dos.ts`).
    let uso: { prompt_tokens?: unknown; completion_tokens?: unknown } | undefined;
    for (let intento = 0; ; intento++) {
      const cuerpoPeticion: Record<string, unknown> = {
        model: modelo,
        max_tokens: TOPE_SALIDA,
        // ── NADA DE `response_format`, Y ESA ES LA DIFERENCIA ──────────────────────────
        //
        // Aqui iba `response_format: { type: 'json_object' }` con la nota "lo cumple tambien
        // sin esto, pero mejor atado". Resulta que atarlo es lo que lo rompe: con el modo JSON,
        // `deepseek-flash` a veces termina de razonar y NO emite nada -- `finish_reason: "stop"`
        // y el contenido vacio --, que es el fallo que tiraba el pase entero.
        //
        // MEDIDO el 23-10-2026, mismas imagenes y mismo prompt:
        //
        //     8 imagenes CON json_object    5 de 6
        //     8 imagenes SIN json_object    6 de 6
        //     4 imagenes CON json_object    4 de 6
        //     4 imagenes SIN json_object    6 de 6
        //
        // Doce de doce sin el modo JSON, nueve de doce con el. Y la nota original tenia razon
        // en lo suyo: el contrato se cumple igual, porque quien lo exige de verdad es
        // `leerVeredictos`, que valida escena, ids, puntuaciones y descripciones.
        //
        // El reintento de REINTENTOS_VACIA se queda como red por si vuelve a aparecer.
        messages: [{ role: 'user', content: contenido }],
      };
      if (sinRazonamiento) cuerpoPeticion.thinking = { type: 'disabled' };
      const r = await conPlazo(fetcher(URL_DEEPSEEK, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + apiKey },
        body: JSON.stringify(cuerpoPeticion),
      }), plazoMs, necesidad.escenaId);
      const cuerpo = await r.text();
      if (r.ok) {
        let elegida: { message?: { content?: unknown }; finish_reason?: unknown } | undefined;
        try {
          const respuesta = JSON.parse(cuerpo);
          elegida = respuesta?.choices?.[0];
          uso = respuesta?.usage;
          texto = String(elegida?.message?.content ?? '');
        }
        catch { throw Object.assign(new Error('DeepSeek no devolvió una respuesta legible al verificar imágenes.'), { code: 'RESPONSE_INVALID' }); }
        // ── UNA RESPUESTA CORTADA: SE REINTENTA UNA VEZ SIN RAZONAMIENTO LARGO ─────────
        //
        // `finish_reason: "length"` con el contenido vacio significa que el modelo agoto los
        // `TOPE_SALIDA` tokens razonando antes de escribir el JSON. En vez de tumbar el montaje
        // entero, se reintenta una sola vez con `thinking: { type: 'disabled' }`. Si aun asi se
        // corta, se declara con el dato y el numero exacto.
        if (!texto.trim() && elegida?.finish_reason === 'length') {
          if (!sinRazonamiento) {
            sinRazonamiento = true;
            o.avisar?.('DeepSeek agotó los ' + TOPE_SALIDA
              + ' tokens razonando: se reintenta esta escena sin razonamiento largo.');
            continue;
          }
          throw Object.assign(new Error('DeepSeek se quedó sin espacio para responder: agotó los '
            + TOPE_SALIDA + ' tokens razonando y no llegó a escribir el resultado.'), { code: 'RESPONSE_INVALID' });
        }
        // ── EN BLANCO: SE VUELVE A PREGUNTAR (ver REINTENTOS_VACIA) ──────────────────────
        //
        // Termino de razonar y no escribio nada. No es un corte, no es la clave y no es el
        // saldo: es el modelo, y a la siguiente suele contestar. Lo caro ya esta hecho -- las
        // imagenes estan descargadas y el prompt montado --, asi que preguntar otra vez cuesta
        // los tokens de entrada y poco mas.
        if (!texto.trim() && enBlanco < REINTENTOS_VACIA) {
          enBlanco++;
          o.avisar?.('DeepSeek se quedó en blanco al mirar las imágenes (intento ' + enBlanco
            + ' de ' + REINTENTOS_VACIA + '): se le vuelve a preguntar.');
          continue;
        }
        if (!texto.trim())
          throw Object.assign(new Error('DeepSeek respondió en blanco ' + (enBlanco + 1)
            + ' veces seguidas al verificar imágenes: terminó de razonar sin escribir el resultado.'),
            { code: 'RESPONSE_INVALID' });
        break;
      }
      const codigo = codigoDe(r.status, cuerpo);
      // Un 429 de ritmo se reintenta con espera creciente; el resto se declara y que decida
      // `verificadorSeguro`. El cuerpo del error nunca lleva la clave: es la respuesta HTTP.
      if (r.status === 429 && intento < REINTENTOS_429) {
        o.avisar?.('DeepSeek pide ir más despacio (429): se reintenta.');
        await dormir(2_000 * (intento + 1));
        continue;
      }
      throw Object.assign(new Error('DeepSeek respondió ' + r.status + ': ' + cuerpo.slice(0, 160)), { code: codigo });
    }

    let crudo: unknown;
    // ── EL MOTIVO LLEVA LO QUE DE VERDAD LLEGO ──────────────────────────────────────────
    //
    // "no devolvió un JSON legible" no dice NADA para arreglarlo: el 23-10-2026 esa frase mando a
    // buscar el fallo en el tamaño de las miniaturas y en el saldo, y no estaba en ninguno de los
    // dos. Con el principio del texto delante se ve en un vistazo si vino vacio, envuelto en
    // ```json, cortado a medias, o con otra forma. Van 200 caracteres: la respuesta es del modelo
    // sobre imagenes publicas, no hay nada que filtrar, y la clave viaja en la cabecera.
    // Tolera la valla de codigo: ver `jsonDeRespuesta`. Antes, un ```json delante tiraba el lote.
    try { crudo = jsonDeRespuesta(texto); }
    catch {
      const muestra = texto.trim() ? JSON.stringify(texto.trim().slice(0, 200)) : '(vino vacía)';
      throw Object.assign(new Error('DeepSeek no devolvió un JSON legible al verificar imágenes. '
        + 'Respondió: ' + muestra), { code: 'RESPONSE_INVALID' });
    }

    const leido = leerVeredictos(candidatas.map(c => c.id), necesidad.escenaId, crudo);
    const entero = (n: unknown) => (Number.isSafeInteger(n) ? n as number : undefined);
    return { ...leido, requestedModelId: modelo, actualModelId: modelo,
      inputTokens: entero(uso?.prompt_tokens), outputTokens: entero(uso?.completion_tokens),
      evaluatedAt, durationMs: Date.now() - comenzado };
  };
}
