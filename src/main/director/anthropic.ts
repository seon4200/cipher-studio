import Anthropic from '@anthropic-ai/sdk';
import type { Director, DirectorInput, DirectorMetadataObserver } from '../../shared/director';
import { INSTRUCCIONES_DIRECTOR } from '../../shared/director-instrucciones';
import { BuildFailure } from '../build/media';

/**
 * EL DIRECTOR EDITORIAL, CON CLAUDE.
 *
 * Mismo contrato que `chatGPTDirector` y `deepseekDirector`: recibe las escenas que Cipher ya
 * delimito y devuelve una propuesta por escena. La INSTRUCCION es literalmente la misma -- vive en
 * `shared/director-instrucciones.ts` y la leen los dos proveedores --, que es lo que permite
 * comparar un video dirigido por ChatGPT con otro dirigido por Claude y saber que la diferencia es
 * el modelo y no el texto que se le dio.
 *
 * Lo que devuelve NO se da por bueno: `validateDirectorProposal` lo valida entero, igual que con
 * los otros proveedores.
 *
 * POR QUE UNA CLAVE Y NO INICIO DE SESION. ChatGPT entra por OAuth (`siwc/runtime.ts`, ~800 lineas
 * con registro dinamico de cliente, PKCE y renovacion de credenciales). Aqui basta una clave de
 * API en el `.env`, como DeepSeek, Pexels o Brave.
 */
export const MODELO_DIRECTOR_POR_DEFECTO = 'claude-opus-5-5';

const idSeguro = (valor: unknown) => typeof valor === 'string' && valor.length <= 200 &&
  /^[A-Za-z0-9_.:-]+$/.test(valor) ? valor : undefined;

export function anthropicDirector(opciones: { apiKey?: string; modelo?: string; cliente?: Pick<Anthropic['messages'], 'stream'> } = {}): Director {
  return {
    id: 'anthropic',
    async propose(input: DirectorInput, signal: AbortSignal, onMetadata?: DirectorMetadataObserver): Promise<unknown> {
      const apiKey = opciones.apiKey ?? process.env.ANTHROPIC_API_KEY;
      // Transporte por el comando `claude` de la PC (sin API), si el .env lo pide.
      const porCli = !opciones.cliente && process.env.CIPHER_CLAUDE_TRANSPORTE === 'cli';
      if (!opciones.cliente && !porCli && !apiKey) throw new BuildFailure('CREDENTIALS', 'Falta ANTHROPIC_API_KEY para dirigir con Claude.');
      const modelo = opciones.modelo || process.env.CIPHER_CLAUDE_MODELO_DIRECTOR || MODELO_DIRECTOR_POR_DEFECTO;
      const mensajes = opciones.cliente ?? (porCli
        ? (await import('../visuals/claude-cli')).clienteClaudeCli()
        : new Anthropic({ apiKey }).messages);
      let texto = '';
      try {
        // EN FLUJO, y no por gusto: la respuesta es una escena por frase -- en un video de cinco
        // minutos son ~80 escenas y decenas de miles de tokens de salida -- y una peticion normal
        // con un `max_tokens` asi de alto se queda sin tiempo antes de terminar.
        const flujo = mensajes.stream({
          model: modelo,
          max_tokens: 64000,
          system: INSTRUCCIONES_DIRECTOR,
          messages: [{ role: 'user', content: JSON.stringify({
            scriptText: input.scriptText, fps: input.fps,
            // La transcripcion del original viaja cuando existe: es con lo que se empareja cada
            // escena del guion reescrito con el momento en que se grabo.
            sourceTranscript: input.sourceTranscript,
            scenes: input.scenes.map(s => ({ id: s.id, text: s.text, contextBefore: s.contextBefore,
              contextAfter: s.contextAfter, category: s.category, startFrame: s.startFrame, frames: s.frames })),
          }) }],
        }, { signal });
        const respuesta = await flujo.finalMessage();
        const modeloReal = idSeguro(respuesta.model);
        const idRespuesta = idSeguro(respuesta.id);
        if (modeloReal || idRespuesta) onMetadata?.({ actualModelId: modeloReal, providerResponseId: idRespuesta });
        // Una negativa del modelo no es un plan a medias: se dice y no se aplica nada.
        if (respuesta.stop_reason === 'refusal')
          throw new BuildFailure('PLAN_RESPONSE', 'Claude declinó dirigir este guion. No se aplicó ninguna escena.');
        if (respuesta.stop_reason === 'max_tokens')
          throw new BuildFailure('PLAN_RESPONSE', 'La propuesta de Claude se cortó por longitud. No se aplicó ninguna escena.', true);
        texto = respuesta.content.filter(b => b.type === 'text').map(b => b.text).join('');
      } catch (error: any) {
        signal.throwIfAborted();
        if (error instanceof BuildFailure) throw error;
        // Se mira el ESTADO y no la clase: `instanceof` falla con dos copias del SDK en memoria
        // (un bundle y el paquete), que es lo que ocurre al empaquetar el proceso principal.
        const estado = typeof error?.status === 'number' ? error.status : 0;
        const mensaje = String(error?.message ?? '');
        if (estado === 401 || estado === 403) throw new BuildFailure('CREDENTIALS', 'La clave de Claude no es válida o fue revocada.');
        if (estado === 429) throw new BuildFailure('USAGE_LIMIT', 'Claude alcanzó un límite de uso. No se cambió de proveedor ni modelo.', true);
        if (estado === 404) throw new BuildFailure('MODEL_UNAVAILABLE', 'El modelo de Claude elegido no está disponible para esta cuenta.');
        if (estado === 400 && /credit|balance|quota|billing/i.test(mensaje))
          throw new BuildFailure('USAGE_LIMIT', 'La cuenta de Claude no tiene saldo. No se aplicó ninguna escena.');
        // Lo mismo que en Gemini: un 5xx es del proveedor y se arregla esperando; decirlo ahorra
        // buscar el fallo donde no esta.
        if (estado >= 500) throw new BuildFailure('PROVIDER_BUSY', 'Los servidores de Claude devolvieron un error temporal (' + estado + '). Vuelve a intentarlo en unos minutos.', true);
        throw new BuildFailure('DIRECTOR_ERROR', 'No se pudo completar la dirección editorial con Claude' + (mensaje ? ': ' + mensaje.slice(0, 160) : '.'), true);
      }
      // MISMA LECTURA TOLERANTE QUE CHATGPT: el JSON se pide por instruccion, asi que puede venir
      // envuelto en una cerca de codigo o con una frase delante. Un JSON CORTADO se sigue
      // rechazando: completarlo aplicaria escenas que el director no decidio.
      try { return leerJsonDelModelo(texto); }
      catch { throw new BuildFailure('PLAN_RESPONSE', 'La propuesta de Claude no es JSON válido. No se aplicó ninguna escena.'); }
    },
  };
}

/** Igual que la de `siwc/runtime.ts`; se repite aqui para no atar este fichero al runtime de ChatGPT. */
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
