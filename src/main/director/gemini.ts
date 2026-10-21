import { GoogleGenAI } from '@google/genai';
import type { Director, DirectorInput, DirectorMetadataObserver } from '../../shared/director';
import { INSTRUCCIONES_DIRECTOR } from '../../shared/director-instrucciones';
import { BuildFailure } from '../build/media';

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

const idSeguro = (valor: unknown) => typeof valor === 'string' && valor.length <= 200 &&
  /^[A-Za-z0-9_.:-]+$/.test(valor) ? valor : undefined;

export function geminiDirector(opciones: { apiKey?: string; modelo?: string;
  cliente?: { interactions: { create: (p: any) => Promise<any> } } } = {}): Director {
  return {
    id: 'gemini',
    async propose(input: DirectorInput, signal: AbortSignal, onMetadata?: DirectorMetadataObserver): Promise<unknown> {
      const apiKey = opciones.apiKey ?? process.env.GEMINI_API_KEY;
      if (!opciones.cliente && !apiKey) throw new BuildFailure('CREDENTIALS', 'Falta GEMINI_API_KEY para dirigir con Gemini.');
      const modelo = opciones.modelo || process.env.CIPHER_GEMINI_MODELO_DIRECTOR || MODELO_DIRECTOR_POR_DEFECTO;
      const cliente = opciones.cliente ?? new GoogleGenAI({ apiKey }) as unknown as { interactions: { create: (p: any) => Promise<any> } };
      let texto = '';
      try {
        const r = await cliente.interactions.create({
          model: modelo,
          input: [{ type: 'text', text: INSTRUCCIONES_DIRECTOR }, { type: 'text', text: JSON.stringify({
            scriptText: input.scriptText, fps: input.fps,
            // La transcripcion del original viaja cuando existe: es con lo que se empareja cada
            // escena del guion reescrito con el momento en que se grabo.
            sourceTranscript: input.sourceTranscript,
            scenes: input.scenes.map(s => ({ id: s.id, text: s.text, contextBefore: s.contextBefore,
              contextAfter: s.contextAfter, category: s.category, startFrame: s.startFrame, frames: s.frames })),
          }) }],
          response_format: { type: 'text', mime_type: 'application/json' },
        });
        signal.throwIfAborted();
        const idRespuesta = idSeguro(r?.id);
        if (idRespuesta) onMetadata?.({ actualModelId: modelo, providerResponseId: idRespuesta });
        else onMetadata?.({ actualModelId: modelo });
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
