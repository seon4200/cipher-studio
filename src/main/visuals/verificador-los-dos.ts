import { appendFile, mkdir } from 'fs/promises';
import path from 'path';
import type { VerificacionImagenesInput, VerificacionImagenesResult } from '../../shared/image-verification';

type Verificador = (i: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>;

/**
 * LOS DOS MIRAN, UNO SOLO DECIDE.
 *
 * POR QUE EXISTE. Jev mira las fotos 2,7 veces mas rapido y 5,5 veces mas barato que DeepSeek
 * (medido el 4-11-2026 con ocho fotos reales a 512 px). Lo que NO se sabe es si acierta igual: con
 * fotos reales, tres mediciones independientes dieron que eligiendo el mejor de ocho acierta al
 * nivel del azar, y una cuarta con personas nombradas dio que fallan en cosas distintas -- Jev
 * puso a otra mujer donde la voz decia un nombre; DeepSeek puso un dibujo falso de tres señores y
 * se autopuntuo 9 de 10.
 *
 * Todas esas mediciones son de banco de pruebas, con lotes armados a mano. La unica que vale de
 * verdad es la que sale de los videos de John, y para tenerla hay que preguntar a los dos sobre el
 * MISMO material. Eso es esto.
 *
 * LA REGLA QUE LO HACE SEGURO: el que decide es SOLO uno. El otro mira, se anota y no influye en
 * nada -- ni eligiendo, ni rompiendo la pasada si se cae, ni retrasandola. El video que sale con
 * el interruptor en "los dos" es BIT A BIT el mismo que saldria con el titular solo. Por eso se
 * puede dejar puesto en produccion sin arriesgar nada.
 *
 * LOS DOS A LA VEZ, NO UNO DETRAS DE OTRO. Se lanzan en paralelo, asi que el pase tarda lo que
 * tarde el mas lento, no la suma. Lo que se mide es el tiempo de cada uno por separado, que es lo
 * que hay que comparar.
 *
 * QUE NO MIDE ESTO, para que nadie lo lea de mas: los dos reciben las mismas candidatas, pero Jev
 * las reescala a 512 px antes de enviarlas (su limite son 1568 px por lado) y DeepSeek las manda
 * tal cual. Si la miniatura de Cipher ya viene por debajo de 512 px, ven exactamente lo mismo; si
 * viene mas grande, Jev ve una version mas pequeña. Cipher tiene medido que a 512 px no cambia ni
 * una decision, pero conviene saberlo antes de atribuir una discrepancia al modelo.
 */

const FICHERO = 'medicion-verificadores.jsonl';
/** Dos fallos seguidos y se deja de preguntar: pagar un fallo por escena no mide nada. */
const FALLOS_PARA_RENDIRSE = 2;

export interface MedicionVerificador {
  ok: boolean;
  ms: number;
  elegida?: string | null;
  notas?: Record<string, number>;
  modelo?: string;
  tokensEntrada?: number;
  tokensSalida?: number;
  error?: string;
}

export interface LineaMedicion {
  momento: string;
  escenaId: string;
  medio: string;
  candidatas: number;
  decide: string;
  coinciden: boolean | null;
  [proveedor: string]: unknown;
}

const notasDe = (r: VerificacionImagenesResult): Record<string, number> =>
  Object.fromEntries(r.veredictos.map(v => [v.id, v.encaja]));

function medir(valor: PromiseSettledResult<VerificacionImagenesResult>, ms: number): MedicionVerificador {
  if (valor.status === 'rejected') {
    const e = valor.reason as { message?: unknown; code?: unknown };
    return { ok: false, ms, error: String(e?.code || '') + ': ' + String(e?.message ?? e).slice(0, 160) };
  }
  const r = valor.value;
  return { ok: true, ms: r.durationMs ?? ms, elegida: r.elegida, notas: notasDe(r),
    modelo: r.actualModelId, tokensEntrada: r.inputTokens, tokensSalida: r.outputTokens };
}

export function verificadorLosDos(o: {
  /** El que manda. Su resultado es el que sale, y su error es el que se propaga. */
  decide: Verificador;
  /** El que solo se anota. Si falta o se cae, esto se comporta como el titular a secas. */
  sombra?: Verificador;
  nombreDecide: string;
  nombreSombra: string;
  /** Donde se escribe el registro. Sin carpeta se mide igual pero no se guarda. */
  carpeta?: string;
  avisar?: (mensaje: string) => void;
  /** Para pruebas: sustituye a la escritura en disco. */
  anotar?: (linea: LineaMedicion) => void | Promise<void>;
}): Verificador {
  let fallosSeguidos = 0;
  let rendida = false;
  // Las escenas pueden ir en paralelo: las lineas se encolan para que no se pisen a medio escribir.
  let cola: Promise<unknown> = Promise.resolve();

  const guardar = (linea: LineaMedicion) => {
    if (o.anotar) { cola = cola.then(() => o.anotar!(linea)).catch(() => undefined); return; }
    if (!o.carpeta) return;
    const destino = path.join(o.carpeta, FICHERO);
    cola = cola
      .then(() => mkdir(path.dirname(destino), { recursive: true }))
      .then(() => appendFile(destino, JSON.stringify(linea) + '\n', 'utf8'))
      // Que no se pueda escribir el registro NO puede tumbar un video: se dice una vez y se sigue.
      .catch(e => o.avisar?.('No se pudo anotar la medición de los verificadores: ' + String((e as Error)?.message || e).slice(0, 120)));
  };

  return async function verificarConLosDos(input: VerificacionImagenesInput): Promise<VerificacionImagenesResult> {
    const t0 = Date.now();
    const conSombra = !!o.sombra && !rendida;
    const [principal, sombra] = await Promise.allSettled([
      o.decide(input),
      conSombra ? o.sombra!(input) : Promise.reject(Object.assign(new Error('no se preguntó'), { code: 'OMITIDO' })),
    ]);
    const ms = Date.now() - t0;

    const mDecide = medir(principal, ms);
    const mSombra = conSombra ? medir(sombra, ms) : null;

    if (mSombra) {
      if (mSombra.ok) fallosSeguidos = 0;
      else if (++fallosSeguidos >= FALLOS_PARA_RENDIRSE) {
        rendida = true;
        o.avisar?.(o.nombreSombra + ' falló ' + fallosSeguidos + ' veces seguidas mirando las fotos: se deja de preguntarle. '
          + o.nombreDecide + ' sigue decidiendo igual, así que el vídeo no cambia.');
      }
    }

    guardar({
      momento: new Date().toISOString(),
      escenaId: input.necesidad.escenaId,
      medio: input.medio ?? 'imagen',
      candidatas: input.candidatas.length,
      decide: o.nombreDecide,
      coinciden: mSombra?.ok && mDecide.ok ? mDecide.elegida === mSombra.elegida : null,
      [o.nombreDecide]: mDecide,
      ...(mSombra ? { [o.nombreSombra]: mSombra } : {}),
    });

    // El error del titular se propaga TAL CUAL: decidir que hacer con el es de `verificadorSeguro`,
    // no de aqui. Y el de la sombra no se propaga nunca.
    if (principal.status === 'rejected') throw principal.reason;
    return principal.value;
  };
}
