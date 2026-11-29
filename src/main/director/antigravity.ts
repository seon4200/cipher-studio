import type { Director, DirectorInput, DirectorMetadataObserver, DirectorScene } from '../../shared/director';
import { INSTRUCCIONES_DIRECTOR } from '../../shared/director-instrucciones';
import { DEFAULT_ANTIGRAVITY_MODEL, MODELOS_ANTIGRAVITY, esModeloAntigravity } from '../../shared/director-provider';
import { BuildFailure } from '../build/media';
import { validateDirectorProposal } from './validate';
import { INSTALAR_AGY, anotarAgy, buscarAgy, falloDeAgy, preguntarAgy } from './agy';

/**
 * EL DIRECTOR EDITORIAL, CON LA SUSCRIPCION DE ANTIGRAVITY DE JOHN (programa oficial `agy`).
 *
 * Mismo contrato y MISMA INSTRUCCION que ChatGPT, Claude y Gemini (`shared/director-instrucciones`),
 * para que dos videos dirigidos por proveedores distintos se puedan comparar. Lo que devuelve NO se
 * da por bueno: `validateDirectorProposal` lo valida entero en el orquestador.
 *
 * SOLO DOS MODELOS, Gemini 4 Carbon y Gemini 4 Hydrogen (decision de John, 20-11-2026: "solo los
 * creditos de Gemini Carbon" y luego "deja los dos para ver como va"). Si el elegido se queda sin
 * cupo NO se cambia al otro por detras: se dice y se elige a mano. Cambiar en silencio haria que dos
 * videos parecieran dirigidos igual sin serlo.
 *
 * EN PARTES, Y SE REPITE SOLO LA PARTE QUE SALE MAL. Con Gemini por clave, la direccion de «ssss»
 * (64 escenas) murio dos veces el 20-11: "no es JSON valido" y "visibleTarget viene vacio" en la
 * escena 22, y en los dos casos se tiro el video entero. Aqui el guion va en partes de 16 escenas:
 * cada una se comprueba al llegar con el mismo validador, y si falla se repite SOLO ESA, diciendole
 * al modelo que fallo. Cada parte lleva el guion entero y la transcripcion del original, porque el
 * director necesita leerlo todo para entender una frase y para emparejarla con el momento grabado.
 */
export const ESCENAS_POR_PARTE = 16;
/** Partes que se piden a la vez. Dos: la mitad de tiempo, sin lanzar media docena de `agy` juntos. */
export const PARTES_A_LA_VEZ = 2;
const PLAZO_PARTE_MS = 8 * 60_000;
const ESPERA_REINTENTO_MS = 4_000;

/**
 * EL MOLDE DE LA RESPUESTA (`--json-schema`): la forma que pide la instruccion, con lo obligatorio
 * de `validateDirectorProposal`. Solo tipos, `required`, `enum` y `minItems`, lo comun a cualquier
 * lector de esquemas: un molde con algo que `agy` no entienda podria tumbar la llamada. Que un texto
 * venga VACIO no lo para el molde; lo para el validador, y entonces se repite la parte.
 */
export const MOLDE_DIRECTOR = {
  type: 'object',
  properties: {
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          visualIntent: { type: 'string' },
          visualProposal: {
            type: 'object',
            properties: {
              idea: { type: 'string' },
              visibleTarget: { type: 'string' },
              relation: { type: 'string', enum: ['literal', 'metaphorical'] },
              rationale: { type: 'string' },
              essentialElements: { type: 'array', items: { type: 'string' }, minItems: 1 },
              optionalDetails: { type: 'array', items: { type: 'string' } },
            },
            required: ['idea', 'visibleTarget', 'relation', 'rationale', 'essentialElements', 'optionalDetails'],
          },
          searchQueries: { type: 'array', items: { type: 'string' } },
          imageSearch: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: ['foto', 'diagrama'] },
              queries: { type: 'array', items: { type: 'string' } },
              mustShow: { type: 'string' },
            },
            required: ['kind', 'queries', 'mustShow'],
          },
          icons: {
            type: 'object',
            properties: {
              sujeto: { type: 'string' },
              contrario: { type: 'string' },
              meta: { type: 'string' },
              opciones: { type: 'array', items: { type: 'string' } },
            },
          },
          onScreenTitle: { type: 'string' },
          onScreenLabels: { type: 'array', items: { type: 'string' } },
          onScreenCaption: { type: 'string' },
          sourceStart: { type: 'number' },
        },
        required: ['id', 'visualIntent', 'visualProposal', 'searchQueries', 'imageSearch',
          'onScreenTitle', 'onScreenLabels', 'onScreenCaption', 'sourceStart'],
      },
    },
  },
  required: ['scenes'],
} as const;

export function enPartes<T>(lista: readonly T[], tam: number): T[][] {
  const partes: T[][] = [];
  for (let i = 0; i < lista.length; i += tam) partes.push(lista.slice(i, i + tam));
  return partes;
}

/** El encargo de una parte: la instruccion de siempre, lo que es esta parte y los datos. */
export function encargoDeParte(input: DirectorInput, escenas: readonly DirectorScene[], n: number, total: number, nota = ''): string {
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
    'NO USES HERRAMIENTAS: no leas ni escribas ficheros, no ejecutes órdenes y no busques en internet. Todo lo que necesitas va en este mensaje. Contesta solo con el JSON.',
    ...(nota ? [`EN EL INTENTO ANTERIOR DE ESTA PARTE FALLÓ ESTO: ${nota} Corrígelo y devuelve la parte entera otra vez.`] : []),
    '',
    'DATOS:',
    datos,
  ].join('\n');
}

const idSeguro = (valor: unknown) => typeof valor === 'string' && valor.length <= 200 &&
  /^[A-Za-z0-9_.:-]+$/.test(valor) ? valor : undefined;
const segundos = (ms: number) => Math.round(ms / 1000) + ' s';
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

export function antigravityDirector(opciones: {
  modelo?: string;
  alProgreso?: (mensaje: string) => void;
  /** Fichero .jsonl donde se anota cada llamada (tiempo, cupo, fallo). Nunca el guion ni la respuesta. */
  registro?: string;
  /** Para las pruebas: un `agy` falso. */
  binario?: string;
  argsPrevios?: readonly string[];
  escenasPorParte?: number;
  aLaVez?: number;
  plazoParteMs?: number;
  esperaReintentoMs?: number;
} = {}): Director {
  return {
    id: 'antigravity',
    async propose(input: DirectorInput, signal: AbortSignal, onMetadata?: DirectorMetadataObserver): Promise<unknown> {
      const modelo = opciones.modelo || DEFAULT_ANTIGRAVITY_MODEL;
      if (!esModeloAntigravity(modelo))
        throw new BuildFailure('MODEL_UNAVAILABLE', 'Con Antigravity solo se dirige con '
          + MODELOS_ANTIGRAVITY.map(m => m.nombre).join(' o ') + '; «' + modelo + '» no está en esa lista.');
      const nombre = MODELOS_ANTIGRAVITY.find(m => m.id === modelo)!.nombre;
      const binario = opciones.binario ?? buscarAgy();
      if (!binario)
        throw new BuildFailure('CREDENTIALS', `No encuentro agy, el programa de Antigravity. Instálalo en PowerShell con: ${INSTALAR_AGY} y después escribe agy una vez para entrar con tu cuenta.`);
      if (!input.scenes.length) return { scenes: [] };
      const tam = entero(opciones.escenasPorParte ?? process.env.CIPHER_AGY_ESCENAS_POR_PARTE, ESCENAS_POR_PARTE, 4, 80);
      const aLaVez = entero(opciones.aLaVez ?? process.env.CIPHER_AGY_A_LA_VEZ, PARTES_A_LA_VEZ, 1, 4);
      const plazo = opciones.plazoParteMs ?? PLAZO_PARTE_MS;
      const espera = opciones.esperaReintentoMs ?? ESPERA_REINTENTO_MS;
      const avisar = opciones.alProgreso ?? (() => {});
      const partes = enPartes(input.scenes, tam);
      // El molde se quita para TODA la pasada si `agy` dice que no lo entiende: sin el, la
      // respuesta se lee igual que con Claude o Gemini (JSON pedido por instruccion).
      let conMolde = process.env.CIPHER_AGY_SIN_MOLDE !== '1';
      avisar(`Antigravity (${nombre}): ${input.scenes.length} escenas en ${partes.length} `
        + (partes.length === 1 ? 'parte' : `partes de hasta ${tam}, ${Math.min(aLaVez, partes.length)} a la vez`) + '.');

      // Si una parte falla sin remedio se paran las demas: no se gasta cupo en un video que ya
      // no se va a poder dirigir entero.
      const corte = new AbortController();
      const alAbortar = () => corte.abort(signal.reason);
      if (signal.aborted) corte.abort(signal.reason);
      else signal.addEventListener('abort', alAbortar, { once: true });
      const resultados: unknown[][] = new Array(partes.length);
      let conversacion: string | undefined;
      let fallo: unknown;
      let siguiente = 0;
      const inicio = Date.now();

      const dirigirParte = async (i: number): Promise<unknown[]> => {
        const escenas = partes[i];
        const sub: DirectorInput = { ...input, scenes: escenas };
        const cual = partes.length > 1 ? `parte ${i + 1} de ${partes.length}` : 'el guion';
        let nota = '';
        let intento = 0;
        let sinMoldeProbado = false;
        while (true) {
          intento++;
          corte.signal.throwIfAborted();
          const usarMolde = conMolde;
          const prompt = encargoDeParte(input, escenas, i + 1, partes.length, nota);
          const r = await preguntarAgy({ binario, argsPrevios: opciones.argsPrevios, modelo, prompt,
            esquema: usarMolde ? MOLDE_DIRECTOR : undefined, plazoMs: plazo, signal: corte.signal });
          corte.signal.throwIfAborted();
          const f = falloDeAgy(r, nombre);
          const base = { que: 'direccion', modelo, parte: i + 1, de: partes.length, escenas: escenas.length,
            intento, conMolde: usarMolde, caracteresEncargo: prompt.length, ms: r.ms, estado: r.estado,
            codigoSalida: r.codigoSalida, bytesSalida: r.bytesSalida, caracteresRespuesta: r.respuesta.length,
            estructurada: r.estructurada !== undefined, uso: r.uso, avisos: r.avisos.slice(0, 300) };
          if (f) {
            await anotarAgy(opciones.registro, { ...base, fallo: f.codigo, motivo: f.mensaje });
            if (f.porEsquema && usarMolde && !sinMoldeProbado) {
              conMolde = false;
              sinMoldeProbado = true;
              intento--;
              avisar(`Antigravity: no acepta el molde de respuesta; se sigue sin él (${cual}).`);
              continue;
            }
            // SIN CUPO NO SE INSISTE: el cupo vuelve en minutos u horas, no en cuatro segundos, y
            // cada intento de mas es otra peticion contra el mismo limite.
            if (!f.reintentable || f.codigo === 'USAGE_LIMIT' || intento >= 2)
              throw new BuildFailure(f.codigo, `${f.mensaje} (${cual}).`, f.reintentable);
            avisar(`Antigravity (${nombre}): ${cual}: ${f.mensaje} Se repite solo esa parte.`);
            await esperar(espera, corte.signal);
            continue;
          }
          if (!conversacion) conversacion = idSeguro(r.conversacion);
          // EL MOLDE MANDA, Y SI NO VINO, EL TEXTO. Con `--json-schema` el objeto llega ya leido en
          // `structured_output`; sin el, se lee el texto con la misma tolerancia que los demas
          // directores (una cerca de codigo o una frase delante no tiran la parte).
          let propuesta: unknown = r.estructurada;
          if (!propuesta || typeof propuesta !== 'object') {
            try { propuesta = leerJsonDelModelo(r.respuesta); } catch { propuesta = undefined; }
          }
          if (Array.isArray(propuesta)) propuesta = { scenes: propuesta };
          try {
            if (propuesta === undefined) throw new BuildFailure('PLAN_RESPONSE', 'la respuesta no es JSON válido.', true);
            validateDirectorProposal(sub, propuesta);
            await anotarAgy(opciones.registro, { ...base, ok: true });
            avisar(`Antigravity (${nombre}): ${cual} lista en ${segundos(r.ms)}.`);
            return (propuesta as { scenes: unknown[] }).scenes;
          } catch (e) {
            const motivo = e instanceof Error ? e.message : String(e);
            await anotarAgy(opciones.registro, { ...base, fallo: 'VALIDACION', motivo: motivo.slice(0, 300) });
            if (intento >= 2)
              throw new BuildFailure('PLAN_RESPONSE', `Antigravity (${nombre}), ${cual}: ${motivo} No se aplicó ninguna escena.`, true);
            nota = motivo;
            avisar(`Antigravity (${nombre}): ${cual} vino mal (${motivo.slice(0, 160)}); se repite solo esa parte.`);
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
      // EL ACTA DICE QUIEN DIRIGIO: el modelo pedido es el que responde (`agy` no cambia de modelo
      // por su cuenta: un modelo que no existe da error, no otro modelo).
      onMetadata?.({ actualModelId: modelo, ...(conversacion ? { providerResponseId: conversacion } : {}) });
      avisar(`Antigravity (${nombre}): dirección completa en ${segundos(Date.now() - inicio)}.`);
      return { scenes: resultados.flat() };
    },
  };
}

/** Igual que en `anthropic.ts`; se repite para no atar este fichero al runtime de ChatGPT. */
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
