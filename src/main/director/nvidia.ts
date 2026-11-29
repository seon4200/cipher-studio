import fs from 'node:fs/promises';
import path from 'node:path';
import type { Director, DirectorInput, DirectorMetadataObserver, DirectorScene } from '../../shared/director';
import { validateDirectorProposal } from './validate';
import { INSTRUCCIONES_DIRECTOR } from '../../shared/director-instrucciones';
import { DEFAULT_NVIDIA_MODEL, MODELOS_NVIDIA, esModeloNvidia } from '../../shared/director-provider';
import { BuildFailure } from '../build/media';

/**
 * EL DIRECTOR EDITORIAL, CON NVIDIA NIM API (integrate.api.nvidia.com/v1).
 *
 * Mismo contrato que los demás directores: recibe las escenas delimitadas por Cipher y devuelve
 * una propuesta validada por escena usando exactamente `INSTRUCCIONES_DIRECTOR`.
 *
 * Los modelos Nemotron 3.5 Super 120B y Nemotron 3 Ultra 550B usan tokens internos de razonamiento
 * (`reasoning_content`) antes de emitir el JSON final. Por eso el guion se dirige en partes de 16
 * escenas (2 a la vez) con `max_tokens: 16384`, reintentando solo la parte que falle.
 */

export const URL_NVIDIA_CHAT = 'https://integrate.api.nvidia.com/v1/chat/completions';
export const ESCENAS_POR_PARTE_NVIDIA = 8;
export const PARTES_A_LA_VEZ_NVIDIA = 4;
const PLAZO_PARTE_MS = 180_000;
const ESPERA_REINTENTO_MS = 3_000;

export function enPartes<T>(lista: readonly T[], tam: number): T[][] {
  const partes: T[][] = [];
  for (let i = 0; i < lista.length; i += tam) partes.push(lista.slice(i, i + tam));
  return partes;
}

export function encargoDeParteNvidia(input: DirectorInput, escenas: readonly DirectorScene[], n: number, total: number, nota = ''): string {
  const datos = JSON.stringify({
    scriptText: input.scriptText, fps: input.fps,
    ...(input.sourceTranscript?.length ? { sourceTranscript: input.sourceTranscript } : {}),
    scenes: escenas.map(s => ({ id: s.id, text: s.text, contextBefore: s.contextBefore,
      contextAfter: s.contextAfter, category: s.category, startFrame: s.startFrame, frames: s.frames })),
  });
  const primera = escenas[0].phraseIndex + 1;
  const ultima = escenas[escenas.length - 1].phraseIndex + 1;
  return [
    INSTRUCCIONES_DIRECTOR,
    '',
    total > 1
      ? `ESTE ENCARGO ES LA PARTE ${n} DE ${total}: en "scenes" van solo las escenas ${primera} a ${ultima} del guion (${escenas.length} escenas). El guion entero va en "scriptText": léelo completo antes de decidir, como pide el paso cero. Devuelve exactamente una entrada por cada escena de "scenes", con su mismo "id", y ninguna más.`
      : `En "scenes" van las ${escenas.length} escenas del guion. Devuelve exactamente una entrada por cada una, con su mismo "id".`,
    'Ningún campo obligatorio puede ir vacío: "visualIntent" y, dentro de "visualProposal", "idea", "visibleTarget", "rationale" y al menos un elemento en "essentialElements". "sourceStart" es siempre un número.',
    'Contesta ÚNICAMENTE con el objeto JSON válido {"scenes":[...]} sin explicaciones ni texto fuera del JSON.',
    ...(nota ? [`EN EL INTENTO ANTERIOR DE ESTA PARTE FALLÓ ESTO: ${nota} Corrígelo y devuelve la parte entera otra vez.`] : []),
    '',
    'DATOS:',
    datos,
  ].join('\n');
}

const idSeguro = (valor: unknown) => typeof valor === 'string' && valor.length <= 200 &&
  /^[A-Za-z0-9_./:-]+$/.test(valor) ? valor : undefined;
const segundos = (ms: number) => (ms / 1000).toFixed(1) + ' s';
const entero = (v: unknown, defecto: number, min: number, max: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : defecto;
};

function esperar(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise<void>((resolver, rechazar) => {
    if (signal.aborted) { rechazar(signal.reason); return; }
    const reloj = setTimeout(() => { signal.removeEventListener('abort', alAbortar); resolver(); }, ms);
    const alAbortar = () => { clearTimeout(reloj); rechazar(signal.reason); };
    signal.addEventListener('abort', alAbortar, { once: true });
  });
}

async function anotarNvidia(registro: string | undefined, entrada: Record<string, unknown>) {
  if (!registro) return;
  try {
    await fs.mkdir(path.dirname(registro), { recursive: true });
    await fs.appendFile(registro, JSON.stringify({ cuando: new Date().toISOString(), ...entrada }) + '\n', 'utf8');
  } catch { /* anotar nunca rompe el pase */ }
}

export async function comprobarNvidia(opciones: {
  modelo?: string;
  nombreModelo?: string;
  probar?: boolean;
  apiKey?: string;
  url?: string;
  registro?: string;
} = {}): Promise<{
  configurado: boolean;
  probado: boolean;
  ok: boolean;
  ms?: number;
  motivo?: string;
}> {
  const apiKey = (opciones.apiKey ?? process.env.NVIDIA_API_KEY ?? '').trim();
  if (!apiKey) {
    return {
      configurado: false,
      probado: false,
      ok: false,
      motivo: 'Falta NVIDIA_API_KEY en el archivo .env.',
    };
  }
  if (!opciones.probar) {
    return { configurado: true, probado: false, ok: true };
  }
  const modelo = esModeloNvidia(opciones.modelo) ? opciones.modelo : DEFAULT_NVIDIA_MODEL;
  const nombre = opciones.nombreModelo || MODELOS_NVIDIA.find(m => m.id === modelo)?.nombre || modelo;
  const t0 = Date.now();
  try {
    const res = await fetch(opciones.url || URL_NVIDIA_CHAT, {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: modelo,
        temperature: 0,
        max_tokens: 64,
        chat_template_kwargs: { enable_thinking: false, thinking: false },
        messages: [{ role: 'system', content: 'detailed thinking off' }, { role: 'user', content: 'Responde solo con la palabra OK.' }],
      }),
      signal: AbortSignal.timeout(25_000),
    });
    const ms = Date.now() - t0;
    const texto = await res.text();
    let cuerpo: any = null;
    try { cuerpo = JSON.parse(texto); } catch { /* texto plano */ }
    if (!res.ok) {
      const detalle = cuerpo?.error?.message || cuerpo?.detail || texto.slice(0, 160) || ('HTTP ' + res.status);
      const motivo = res.status === 401 || res.status === 403
        ? 'La clave NVIDIA_API_KEY no es válida o expiró.'
        : res.status === 429
          ? `${nombre} alcanzó el límite de peticiones de NVIDIA.`
          : `${nombre} devolvió error (${res.status}): ${detalle}`;
      await anotarNvidia(opciones.registro, { que: 'prueba', modelo, ms, estado: res.status, ok: false, motivo });
      return { configurado: true, probado: true, ok: false, ms, motivo };
    }
    const respuesta = String(cuerpo?.choices?.[0]?.message?.content ?? '').trim();
    await anotarNvidia(opciones.registro, { que: 'prueba', modelo, ms, estado: res.status, ok: true, caracteresRespuesta: respuesta.length });
    return { configurado: true, probado: true, ok: true, ms };
  } catch (e: any) {
    const ms = Date.now() - t0;
    const motivo = e?.name === 'TimeoutError'
      ? `${nombre} no respondió en 25 s.`
      : `No se pudo conectar con NVIDIA: ${String(e?.message || e).slice(0, 160)}`;
    await anotarNvidia(opciones.registro, { que: 'prueba', modelo, ms, ok: false, motivo });
    return { configurado: true, probado: true, ok: false, ms, motivo };
  }
}

export function nvidiaDirector(opciones: {
  apiKey?: string;
  modelo?: string;
  url?: string;
  alProgreso?: (mensaje: string) => void;
  registro?: string;
  escenasPorParte?: number;
  aLaVez?: number;
  plazoParteMs?: number;
  esperaReintentoMs?: number;
} = {}): Director {
  return {
    id: 'nvidia',
    async propose(input: DirectorInput, signal: AbortSignal, onMetadata?: DirectorMetadataObserver): Promise<unknown> {
      const apiKey = (opciones.apiKey ?? process.env.NVIDIA_API_KEY ?? '').trim();
      if (!apiKey) throw new BuildFailure('CREDENTIALS', 'Falta NVIDIA_API_KEY en el archivo .env para dirigir con NVIDIA.');
      const pedido = (opciones.modelo || process.env.CIPHER_NVIDIA_MODELO_DIRECTOR || DEFAULT_NVIDIA_MODEL).trim();
      const modelo = esModeloNvidia(pedido) ? pedido : DEFAULT_NVIDIA_MODEL;
      const nombre = MODELOS_NVIDIA.find(m => m.id === modelo)?.nombre || modelo;
      if (!input.scenes.length) return { scenes: [] };

      const tam = entero(opciones.escenasPorParte ?? process.env.CIPHER_NVIDIA_ESCENAS_POR_PARTE, ESCENAS_POR_PARTE_NVIDIA, 4, 80);
      const aLaVez = entero(opciones.aLaVez ?? process.env.CIPHER_NVIDIA_A_LA_VEZ, PARTES_A_LA_VEZ_NVIDIA, 1, 4);
      const plazo = opciones.plazoParteMs ?? PLAZO_PARTE_MS;
      const espera = opciones.esperaReintentoMs ?? ESPERA_REINTENTO_MS;
      const avisar = opciones.alProgreso ?? (() => {});
      const partes = enPartes(input.scenes, tam);

      avisar(`NVIDIA (${nombre}): ${input.scenes.length} escenas en ${partes.length} `
        + (partes.length === 1 ? 'parte' : `partes de hasta ${tam}, ${Math.min(aLaVez, partes.length)} a la vez`) + '.');

      const corte = new AbortController();
      const alAbortar = () => corte.abort(signal.reason);
      if (signal.aborted) corte.abort(signal.reason);
      else signal.addEventListener('abort', alAbortar, { once: true });

      const resultados: unknown[][] = new Array(partes.length);
      let idRespuesta: string | undefined;
      let modeloReal: string | undefined;
      let fallo: unknown;
      let siguiente = 0;
      const inicio = Date.now();

      const dirigirParte = async (i: number): Promise<unknown[]> => {
        const escenas = partes[i];
        const sub: DirectorInput = { ...input, scenes: escenas };
        const cual = partes.length > 1 ? `parte ${i + 1} de ${partes.length}` : 'el guion';
        let nota = '';
        let intento = 0;
        while (true) {
          intento++;
          corte.signal.throwIfAborted();
          const prompt = encargoDeParteNvidia(input, escenas, i + 1, partes.length, nota);
          const t0 = Date.now();
          const señalIntento = AbortSignal.any([corte.signal, AbortSignal.timeout(plazo)]);
          let res: Response;
          try {
            res = await fetch(opciones.url || URL_NVIDIA_CHAT, {
              method: 'POST',
              headers: {
                'Authorization': 'Bearer ' + apiKey,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                model: modelo,
                temperature: 0.2,
                max_tokens: 16384,
                chat_template_kwargs: { enable_thinking: false, thinking: false },
                messages: [
                  { role: 'system', content: 'detailed thinking off' },
                  { role: 'user', content: prompt },
                ],
              }),
              signal: señalIntento,
            });
          } catch (e: any) {
            corte.signal.throwIfAborted();
            const ms = Date.now() - t0;
            const motivo = e?.name === 'TimeoutError'
              ? `NVIDIA (${nombre}) tardó más de ${segundos(plazo)} en ${cual}`
              : `Error de red con NVIDIA (${nombre}): ${String(e?.message || e).slice(0, 160)}`;
            await anotarNvidia(opciones.registro, { que: 'direccion', modelo, parte: i + 1, de: partes.length, intento, ms, fallo: 'RED', motivo });
            if (intento >= 2) throw new BuildFailure('PROVIDER_BUSY', motivo + '.', true);
            avisar(`${motivo}. Se repite solo esa parte.`);
            await esperar(espera, corte.signal);
            continue;
          }

          const ms = Date.now() - t0;
          const textoBruto = await res.text();
          let cuerpo: any = null;
          try { cuerpo = JSON.parse(textoBruto); } catch { /* no es json */ }

          if (!res.ok) {
            const detalle = String(cuerpo?.error?.message || cuerpo?.detail || textoBruto.slice(0, 160) || '');
            await anotarNvidia(opciones.registro, { que: 'direccion', modelo, parte: i + 1, de: partes.length, intento, ms, estado: res.status, motivo: detalle });
            if (res.status === 401 || res.status === 403)
              throw new BuildFailure('CREDENTIALS', 'La clave NVIDIA_API_KEY no es válida o fue revocada.');
            if (res.status === 404 || res.status === 410)
              throw new BuildFailure('MODEL_UNAVAILABLE', `El modelo de NVIDIA elegido (${nombre}) no está disponible para esta cuenta.`);
            if (res.status === 429) {
              if (intento >= 2)
                throw new BuildFailure('USAGE_LIMIT', `NVIDIA (${nombre}) alcanzó un límite de uso en ${cual}. No se cambió de modelo.`, true);
              avisar(`NVIDIA (${nombre}): límite de velocidad en ${cual}; esperando ${segundos(espera)} para reintentar solo esa parte.`);
              await esperar(espera, corte.signal);
              continue;
            }
            if (res.status >= 500 && intento < 2) {
              avisar(`NVIDIA (${nombre}): error temporal (${res.status}) en ${cual}; se repite solo esa parte.`);
              await esperar(espera, corte.signal);
              continue;
            }
            throw new BuildFailure(res.status >= 500 ? 'PROVIDER_BUSY' : 'DIRECTOR_ERROR',
              `No se pudo completar la dirección con NVIDIA (${nombre}, ${cual})` + (detalle ? ': ' + detalle : '.'), res.status >= 500);
          }

          if (!idRespuesta) idRespuesta = idSeguro(cuerpo?.id);
          if (!modeloReal) modeloReal = idSeguro(cuerpo?.model) || modelo;
          const textoModelo = String(cuerpo?.choices?.[0]?.message?.content ?? '');
          let propuesta: unknown;
          try {
            propuesta = leerJsonDelModelo(textoModelo);
            if (Array.isArray(propuesta)) propuesta = { scenes: propuesta };
            validateDirectorProposal(sub, propuesta);
            await anotarNvidia(opciones.registro, {
              que: 'direccion', modelo, parte: i + 1, de: partes.length, escenas: escenas.length,
              intento, ms, ok: true, uso: cuerpo?.usage,
            });
            avisar(`NVIDIA (${nombre}): ${cual} lista en ${segundos(ms)}.`);
            return (propuesta as { scenes: unknown[] }).scenes;
          } catch (e) {
            const motivo = e instanceof Error ? e.message : String(e);
            await anotarNvidia(opciones.registro, {
              que: 'direccion', modelo, parte: i + 1, de: partes.length, escenas: escenas.length,
              intento, ms, fallo: 'VALIDACION', motivo: motivo.slice(0, 300),
            });
            if (intento >= 2)
              throw new BuildFailure('PLAN_RESPONSE', `NVIDIA (${nombre}), ${cual}: ${motivo} No se aplicó ninguna escena.`, true);
            nota = motivo;
            avisar(`NVIDIA (${nombre}): ${cual} vino con formato incompleto (${motivo.slice(0, 140)}); se repite solo esa parte.`);
          }
        }
      };

      const trabajador = async () => {
        while (fallo === undefined && siguiente < partes.length) {
          const i = siguiente++;
          try { resultados[i] = await dirigirParte(i); }
          catch (e) {
            if (fallo === undefined) fallo = e;
            corte.abort(e);
          }
        }
      };

      try {
        await Promise.all(Array.from({ length: Math.min(aLaVez, partes.length) }, trabajador));
      } finally {
        signal.removeEventListener('abort', alAbortar);
      }
      signal.throwIfAborted();
      if (fallo !== undefined) throw fallo;
      onMetadata?.({ actualModelId: modeloReal || modelo, ...(idRespuesta ? { providerResponseId: idRespuesta } : {}) });
      avisar(`NVIDIA (${nombre}): dirección completa en ${segundos(Date.now() - inicio)}.`);
      return { scenes: resultados.flat() };
    },
  };
}

function leerJsonDelModelo(texto: string): unknown {
  const limpio = String(texto ?? '').replace(/^\uFEFF/, '').trim();
  const intentos: string[] = [limpio];
  const cerca = /```(?:json)?\s*([\s\S]*?)```/i.exec(limpio);
  if (cerca) intentos.push(cerca[1].trim());
  const a = limpio.indexOf('{'), b = limpio.lastIndexOf('}');
  if (a >= 0 && b > a) intentos.push(limpio.slice(a, b + 1));
  for (const intento of intentos) {
    if (!intento) continue;
    try { return JSON.parse(intento); } catch { /* se prueba el siguiente */ }
  }
  throw new Error('la respuesta no contiene un JSON válido');
}
