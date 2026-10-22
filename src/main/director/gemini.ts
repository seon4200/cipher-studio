import { GoogleGenAI } from '@google/genai';
import type { Director, DirectorInput, DirectorMetadataObserver } from '../../shared/director';
import { INSTRUCCIONES_DIRECTOR } from '../../shared/director-instrucciones';
import { BuildFailure } from '../build/media';
import { clavesGemini, conClaveGemini } from '../gemini-claves';

/**
 * EL DIRECTOR EDITORIAL, CON GEMINI.
 *
 * Mismo contrato que ChatGPT, Claude y DeepSeek, y LA MISMA INSTRUCCION: vive en
 * `shared/director-instrucciones.ts` y la leen todos. Es lo que permite dirigir el mismo guion con
 * dos proveedores y saber que la diferencia es el modelo, no el texto que se le dio.
 *
 * Lo que devuelve NO se da por bueno: `validateDirectorProposal` lo valida entero.
 *
 * POR QUE AQUI SI EL MODELO MAYOR, al reves que en el verificador. `gemini-3.8-flash` da 20
 * peticiones al dia en el nivel gratuito: para verificar imagenes es inservible (un video necesita
 * unas 54), pero dirigir es UNA llamada por video, asi que 20 al dia son 20 videos. Y es la
 * decision dificil del sistema: escribir el guion visual y, sobre todo, decidir si de cada frase
 * PUEDE existir una fotografia (`imageSearch.kind`). Ahi conviene el modelo mas capaz que entre.
 *
 * Aun asi es mas pequeño que los modelos que dirigen en los otros proveedores, y eso NO esta
 * medido todavia: hay que comparar un video dirigido por Gemini con uno dirigido por ChatGPT.
 * `CIPHER_GEMINI_MODELO_DIRECTOR` lo cambia sin tocar codigo.
 */
export const MODELO_DIRECTOR_POR_DEFECTO = 'gemini-3.8-flash';
/** A cual se cae si el elegido esta saturado, de mas a menos capaz. */
export const MODELOS_DE_RESPALDO = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];
const INTENTOS_POR_MODELO = 2;
const ESPERA_REINTENTO_MS = 4_000;

const idSeguro = (valor: unknown) => typeof valor === 'string' && valor.length <= 200 &&
  /^[A-Za-z0-9_.:-]+$/.test(valor) ? valor : undefined;

/**
 * CUANTO SE ESPERA A GEMINI ANTES DE DARLO POR COLGADO.
 *
 * POR QUE HACE FALTA. Sin plazo, una llamada que no vuelve deja la pasada esperando PARA SIEMPRE,
 * y lo peor es que la escalera de reintentos y el cambio de modelo no se activan: solo saltan ante
 * un ERROR, y un cuelgue no es un error. MEDIDO en una pasada real: cinco minutos con la carpeta
 * de la tirada vacia, sin acta, sin reintento y sin cambio de modelo.
 *
 * DE DONDE SALE EL NUMERO. De las 46 direcciones medidas en proyectos reales, no de una
 * estimacion. La primera version de esto ponia 120 s y habria cortado 22 de esas 46 llamadas que
 * TERMINARON BIEN:
 *
 *     mediana 117,6 s · percentil 90 224,2 s · maxima 308,3 s
 *     cortando a  60 s -> 82% cortadas      cortando a 300 s -> 2%
 *     cortando a 120 s -> 47% cortadas      cortando a 420 s -> 0%
 *
 * Por eso el suelo es 420 s: el primer valor que no se lleva por delante ningun trabajo bueno.
 * Cortar a un director que estaba a punto de responder es peor que esperar de mas, porque la
 * pasada se pierde entera.
 *
 * EL TERMINO POR ESCENA ES PEQUEÑO A PROPOSITO. El coste por escena BAJA cuanto mas largo es el
 * guion -- 22 s/escena con 14 escenas, 2,6 s/escena con 44 --, porque lo que pesa es el arranque.
 * Un termino lineal grande daria plazos absurdos en los videos largos.
 *
 * Al agotarse se trata como PROVIDER_BUSY -- que es lo que de verdad suele ser -- y asi entra en la
 * maquinaria que ya existe: reintentar, y si insiste, bajar a otro modelo.
 */
/**
 * ¿La respuesta vino CORTADA por longitud?
 *
 * Se mira en varios sitios porque la forma exacta cambia entre versiones del SDK y entre la API
 * de `interactions` y la de `generateContent`. Lo que no cambia es el valor: `MAX_TOKENS`.
 */
function truncada(r: any): boolean {
  const motivos = [r?.finish_reason, r?.finishReason,
    ...(Array.isArray(r?.candidates) ? r.candidates.map((c: any) => c?.finish_reason ?? c?.finishReason) : [])];
  return motivos.some(m => String(m || '').toUpperCase() === 'MAX_TOKENS');
}

function plazoDirector(escenas: number): number {
  return 420_000 + escenas * 4_000;
}

/** La promesa, o un fallo de saturacion si se pasa del plazo. */
async function conPlazo<T>(tarea: Promise<T>, ms: number, modelo: string): Promise<T> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      tarea,
      new Promise<never>((_, rechazar) => {
        reloj = setTimeout(() => rechazar(new BuildFailure('PROVIDER_BUSY',
          `Gemini no respondió en ${Math.round(ms / 1000)} s con ${modelo}.`, true)), ms);
      }),
    ]);
  } finally { clearTimeout(reloj); }
}

export function geminiDirector(opciones: { apiKey?: string; modelo?: string;
  alProgreso?: (mensaje: string) => void;
  cliente?: { interactions: { create: (p: any) => Promise<any> } } } = {}): Director {
  return {
    id: 'gemini',
    async propose(input: DirectorInput, signal: AbortSignal, onMetadata?: DirectorMetadataObserver): Promise<unknown> {
      if (!opciones.cliente && !opciones.apiKey && !clavesGemini().length)
        throw new BuildFailure('CREDENTIALS', 'Falta GEMINI_API_KEY para dirigir con Gemini.');
      const modelo = opciones.modelo || process.env.CIPHER_GEMINI_MODELO_DIRECTOR || MODELO_DIRECTOR_POR_DEFECTO;
      // ── VARIAS CUENTAS DE GEMINI ───────────────────────────────────────────────────────────
      //
      // Con una sola clave, el dia se para a medias en cuanto se agota el nivel gratuito, y 60
      // videos diarios no caben en una cuenta. Si la clave en uso dice basta, `conClaveGemini`
      // pasa a la siguiente y la escalera de modelos se repite entera con ella. Ver
      // `gemini-claves.ts`; en los avisos se habla de "clave 2 de 3", nunca de su valor.
      let cliente!: { interactions: { create: (p: any) => Promise<any> } };
      return await conClaveGemini({
        codigoDe: (e: any) => String(e?.code ?? ''),
        avisar: opciones.alProgreso,
        // Con un cliente inyectado o una clave concreta no hay nada que rotar.
        clavesFijas: opciones.cliente ? [''] : opciones.apiKey ? [opciones.apiKey] : undefined,
        tarea: async (apiKey: string) => {
          cliente = opciones.cliente
            ?? new GoogleGenAI({ apiKey }) as unknown as { interactions: { create: (p: any) => Promise<any> } };
          return await dirigirConLaClave();
        },
      });

      async function dirigirConLaClave(): Promise<unknown> {
      // ── UN BACHE DE GOOGLE NO PUEDE TUMBAR LA PASADA ───────────────────────────────────────
      //
      // Dirigir es UNA llamada, y un 503 ("is currently experiencing high demand") significa
      // "vuelve en un minuto". MEDIDO en un dia real: tres intentos manuales perdidos y ~10
      // minutos de John porque el fallo paraba todo; y probando los modelos uno a uno, 3.8 seguia
      // saturado mientras 3.6 respondia en 2,5 s y 3.5-flash-lite en 1,5 s.
      //
      // Asi que primero se REINTENTA el modelo elegido -- a veces el segundo intento ya pasa -- y
      // solo si insiste se CAMBIA a otro, avisando. Nunca en silencio: el acta tiene que decir con
      // que modelo se dirigio de verdad, o dos videos distintos pareceran el mismo.
      const alternativas = [modelo, ...MODELOS_DE_RESPALDO.filter(m => m !== modelo)];
      let ultimoFallo: BuildFailure | undefined;
      for (const [iModelo, modeloActual] of alternativas.entries()) {
        for (let intento = 0; intento < INTENTOS_POR_MODELO; intento++) {
          if (intento > 0 || iModelo > 0) {
            signal.throwIfAborted();
            await new Promise<void>(r => setTimeout(r, ESPERA_REINTENTO_MS * intento));
          }
          try {
            return await unIntento(modeloActual, iModelo > 0);
          } catch (e) {
            // Solo los baches del proveedor se reintentan. Una clave mala o un modelo que no
            // existe no mejoran por insistir, y gastarian minutos para acabar igual.
            if (!(e instanceof BuildFailure) || e.code !== 'PROVIDER_BUSY') throw e;
            ultimoFallo = e;
            opciones.alProgreso?.(`Gemini: ${modeloActual} saturado` +
              (intento + 1 < INTENTOS_POR_MODELO ? `, reintento ${intento + 2} de ${INTENTOS_POR_MODELO}…`
                : iModelo + 1 < alternativas.length ? `; se prueba con ${alternativas[iModelo + 1]}.` : '.'));
          }
        }
      }
      throw ultimoFallo ?? new BuildFailure('PROVIDER_BUSY', 'Gemini está saturado en todos sus modelos. Vuelve a intentarlo en unos minutos.', true);

      async function unIntento(modeloActual: string, esRespaldo: boolean): Promise<unknown> {
      let texto = '';
      try {
        const r = await conPlazo(cliente.interactions.create({
          model: modeloActual,
          input: [{ type: 'text', text: INSTRUCCIONES_DIRECTOR }, { type: 'text', text: JSON.stringify({
            scriptText: input.scriptText, fps: input.fps,
            // La transcripcion del original viaja cuando existe: es con lo que se empareja cada
            // escena del guion reescrito con el momento en que se grabo.
            sourceTranscript: input.sourceTranscript,
            scenes: input.scenes.map(s => ({ id: s.id, text: s.text, contextBefore: s.contextBefore,
              contextAfter: s.contextAfter, category: s.category, startFrame: s.startFrame, frames: s.frames })),
          }) }],
          response_format: { type: 'text', mime_type: 'application/json' },
          // ── SIN ESTO LA RESPUESTA SE CORTA Y NADIE SE ENTERA ──────────────────────────
          //
          // Aqui no se pedia ningun tope, asi que mandaba el de por defecto del modelo. El
          // director escribe MUCHO -- por cada escena: intencion, propuesta, dos consultas, el
          // plan de imagen, los iconos, titulo, rotulos y pie --, y al pasarse del tope la
          // respuesta llega CORTADA: un JSON a medias.
          //
          // MEDIDO en una pasada real: la direccion murio con "La propuesta de Gemini no es JSON
          // valido", que suena a que el modelo contesto mal cuando la verdad era que se quedo sin
          // espacio para terminar. El director de Claude ya pedia 64.000 y ademas comprobaba el
          // corte; este no hacia ni lo uno ni lo otro.
          generation_config: { max_output_tokens: 64_000 },
        }), plazoDirector(input.scenes.length), modeloActual);
        signal.throwIfAborted();
        // UNA RESPUESTA CORTADA SE DICE POR SU NOMBRE. Completarla a mano aplicaria escenas que
        // el director no llego a decidir; y llamarlo "JSON invalido" manda a buscar el fallo
        // donde no esta. Se marca como reintentable: con otro modelo puede caber.
        if (truncada(r)) throw new BuildFailure('PLAN_RESPONSE',
          `La propuesta de Gemini se cortó por longitud con ${modeloActual}. No se aplicó ninguna escena.`, true);
        const idRespuesta = idSeguro(r?.id);
        // EL ACTA DICE QUE MODELO RESPONDIO DE VERDAD, no cual se pidio: si hubo cambio por
        // saturacion, dos pasadas con la misma configuracion no son comparables sin saberlo.
        if (esRespaldo) opciones.alProgreso?.(`Gemini: dirigido con ${modeloActual} en vez de ${modelo} (el elegido estaba saturado).`);
        onMetadata?.({ actualModelId: modeloActual, ...(idRespuesta ? { providerResponseId: idRespuesta } : {}) });
        texto = String(r?.output_text ?? '');
      } catch (error: any) {
        signal.throwIfAborted();
        if (error instanceof BuildFailure) throw error;
        const estado = typeof error?.status === 'number' ? error.status : typeof error?.code === 'number' ? error.code : 0;
        const m = String(error?.message ?? '').toLowerCase();
        if (estado === 401 || estado === 403 || /api key|permission/.test(m)) throw new BuildFailure('CREDENTIALS', 'La clave de Gemini no es válida o no tiene permiso.');
        // En el nivel gratuito esto es lo mas probable, y es temporal: se reintenta mas tarde.
        if (estado === 429 || /quota|rate limit|resource.?exhausted/.test(m))
          throw new BuildFailure('USAGE_LIMIT', 'Gemini alcanzó el límite del nivel gratuito. Espera unos minutos y vuelve a intentarlo.', true);
        if (estado === 404 || /not found|unsupported model/.test(m)) throw new BuildFailure('MODEL_UNAVAILABLE', 'El modelo de Gemini elegido no está disponible para esta clave.');
        // ── UN 503 ES "VUELVE LUEGO", NO "ESTA ROTO" ──────────────────────────────────────
        //
        // Gemini devuelve 503 cuando SUS servidores estan saturados: "is currently experiencing
        // high demand, spikes in demand are usually temporary". El mensaje generico de abajo no
        // dejaba distinguir eso de un fallo de configuracion, y no se puede: uno se arregla
        // esperando o cambiando de modelo y el otro no. Se dice cual es y que hacer.
        if (estado === 503 || /high demand|overloaded|unavailable|try again later/.test(m))
          throw new BuildFailure('PROVIDER_BUSY', 'Los servidores de Gemini están saturados con ese modelo. Espera unos minutos o elige otro modelo de Gemini.', true);
        if (estado >= 500) throw new BuildFailure('PROVIDER_BUSY', 'Gemini devolvió un error temporal (' + estado + '). Vuelve a intentarlo en unos minutos.', true);
        throw new BuildFailure('DIRECTOR_ERROR', 'No se pudo completar la dirección editorial con Gemini' + (m ? ': ' + String(error?.message ?? '').slice(0, 160) : '.'), true);
      }
      // MISMA LECTURA TOLERANTE: el JSON se pide por instruccion y puede venir envuelto. Un JSON
      // CORTADO se sigue rechazando: completarlo aplicaria escenas que el director no decidio.
      try { return leerJsonDelModelo(texto); }
      catch { throw new BuildFailure('PLAN_RESPONSE', 'La propuesta de Gemini no es JSON válido. No se aplicó ninguna escena.'); }
      }
      }
    },
  };
}

/** Igual que en los otros directores; se repite para no atar este fichero a ninguno de ellos. */
function leerJsonDelModelo(texto: string): unknown {
  const limpio = String(texto ?? '').replace(/^﻿/, '').trim();
  const intentos: string[] = [limpio];
  const cerca = /```(?:json)?\s*([\s\S]*?)```/i.exec(limpio);
  if (cerca) intentos.push(cerca[1].trim());
  const a = limpio.indexOf('{'), b = limpio.lastIndexOf('}');
  if (a >= 0 && b > a) intentos.push(limpio.slice(a, b + 1));
  for (const intento of intentos) {
    if (!intento) continue;
    try { return JSON.parse(intento); } catch { /* se prueba el siguiente */ }
  }
  throw new Error('la respuesta no contiene un JSON valido');
}
