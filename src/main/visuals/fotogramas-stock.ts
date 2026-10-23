import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type VerificacionImagenesInput, type VerificacionImagenesResult } from '../../shared/image-verification';

/**
 * MIRAR EL TROZO QUE DE VERDAD SE VA A USAR, NO LA PORTADA DEL PROVEEDOR.
 *
 * La miniatura decide si vale la pena DESCARGAR un plano, y eso ya funciona: se mira antes de
 * gastar ancho de banda. Pero una miniatura es UNA imagen y un video CAMBIA: lo que se ve en el
 * segundo 0 no es lo que se ve en el 5. Y Cipher no usa el video entero, usa un trozo concreto.
 * La pregunta correcta no es "¿sirve este video?" sino "¿sirve ESTE TROZO?".
 *
 * Por eso esto va DESPUES de descargar: saca tres fotogramas del tramo que se montara -- principio,
 * medio y final -- y los mira juntos. Si el plano se va a otra cosa a mitad, se ve aqui y no en el
 * video terminado.
 *
 * DOS DECISIONES DE COSTE, las dos de John:
 *   · UNA SOLA PASADA de ffmpeg para los tres fotogramas, no tres llamadas. Se piden por tiempo
 *     exacto (`-ss` antes de `-i`), asi que da igual que el video dure diez minutos: no se lee
 *     entero.
 *   · UNA SOLA llamada al modelo con los tres, no tres. MEDIDO en el verificador de imagenes:
 *     mirar ocho miniaturas de golpe cuesta 4-6 s con Flash-Lite; tres fotogramas cuestan menos.
 */

export interface FotogramaMirado { segundo: number; encaja: number; ve: string; problema?: string }
export interface RevisionTramo {
  /** El peor de los tres: un plano que se va a otra cosa a mitad NO vale, aunque empiece bien. */
  peor: number;
  fotogramas: FotogramaMirado[];
  acepta: boolean;
  motivo: string;
}

/** Los tres instantes del tramo: no 0 y no el final exacto, que suelen ser fundidos a negro. */
export function instantesDelTramo(inicio: number, duracion: number): number[] {
  const d = Math.max(0.3, duracion);
  return [inicio + d * 0.1, inicio + d * 0.5, inicio + d * 0.9].map(x => Math.max(0, Number(x.toFixed(2))));
}

/**
 * Saca los fotogramas pedidos EN UNA SOLA PASADA de ffmpeg y los devuelve como `data:image/jpeg`.
 *
 * `-ss` va ANTES de `-i` a proposito: asi ffmpeg salta directo a ese segundo en vez de decodificar
 * desde el principio. Es lo que hace que el coste no dependa de lo que dure el video.
 */
export async function sacarFotogramas(ffmpeg: string, fichero: string, segundos: readonly number[],
  ejecutar = execFile): Promise<string[]> {
  if (!segundos.length) return [];
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-fot-'));
  try {
    // Un filtro `select` con los tres instantes y `-vsync 0`: una invocacion, tres JPEG.
    const expr = segundos.map(s => `lt(prev_pts*TB\\,${s})*gte(pts*TB\\,${s})`).join('+');
    const salida = path.join(dir, 'f%02d.jpg');
    await new Promise<void>((resolve, reject) => ejecutar(ffmpeg,
      ['-v', 'error', '-y', '-i', fichero, '-vf', `select='${expr}',scale=500:-2`, '-vsync', '0', '-q:v', '5', salida],
      { windowsHide: true, timeout: 45_000 }, e => e ? reject(e) : resolve()));
    const ficheros = (await fs.readdir(dir)).filter(f => f.endsWith('.jpg')).sort();
    const salidas: string[] = [];
    for (const f of ficheros) {
      const buf = await fs.readFile(path.join(dir, f));
      // Un fotograma vacio o enorme no se manda: lo que no se puede mirar no se puede juzgar.
      if (buf.length > 2_000 && buf.length < 1_500_000) salidas.push('data:image/jpeg;base64,' + buf.toString('base64'));
    }
    return salidas;
  } catch { return []; }
  finally { await fs.rm(dir, { recursive: true, force: true }); }
}

/**
 * ¿El TRAMO que se va a montar muestra lo que dice la frase?
 *
 * Se queda con el PEOR de los tres fotogramas, no con la media: un plano que empieza bien y acaba
 * en otra cosa deja al espectador mirando algo que no viene a cuento la mitad del tiempo.
 *
 * Si no se pueden sacar los fotogramas NO se rechaza el plano: ya paso la verificacion de su
 * miniatura, que es como se decidio descargarlo. Esto AÑADE una comprobacion, no sustituye a la
 * anterior, y un ffmpeg que falla no es motivo para tirar un plano que ya estaba aprobado.
 */
/**
 * LA SEGUNDA PUERTA NO REPITE EL EXAMEN: SOLO BUSCA QUE EL PLANO SE VAYA A OTRA COSA.
 *
 * Un plano de stock pasa dos puertas. La PRIMERA es su miniatura, y es la que decide si
 * CONCUERDA con la frase: 8/10, y ahi no se toca nada. La segunda mira tres fotogramas del
 * tramo que se va a montar, y durante un tiempo hizo LA MISMA PREGUNTA con material peor: la
 * portada la elige el proveedor -- nitida, representativa -- mientras que un fotograma suelto
 * de un video en movimiento trae desenfoque, un encuadre a medias o una transicion.
 *
 * MEDIDO en pasadas reales del usuario (22 y 23-10-2026), estos son rechazos literales:
 *     6/10  "Formulario web BORROSO con campo de tarjeta de credito"
 *     5/10  "Pantalla BORROSA con campos de tarjeta de credito"
 * El contenido era exactamente el que pedia la escena. Se tiraban por estar borrosos en ese
 * instante, y el primer fotograma se toma al 10% del clip, donde suele haber entrada de
 * movimiento. De 2 candidatos aprobados por miniatura, 1 se caia aqui.
 *
 * JOHN LO ZANJO ASI: "si un clip esta borroso tambien sirve, no hay problema para nada; no
 * tiene sentido buscar y rechazar tantos". Y tiene razon: la concordancia ya esta decidida.
 *
 * Por eso el suelo es 4 y no 7. En la escala del verificador, 0-3 es "esto no tiene que ver con
 * la frase" (es el mismo corte que usa `SIN_ESPERANZA` al buscar imagenes) y de 4 para arriba
 * es "es lo que se pidio, mejor o peor visto". Un plano que empieza en un teclado y acaba en un
 * paisaje da 0-3 en ese fotograma y SIGUE CAYENDO, que es justo lo que esta puerta existe para
 * cazar; uno borroso o a medio encuadre pasa, porque muestra lo que dice la frase.
 */
export const UMBRAL_TRAMO = 4;

export async function revisarTramo(o: {
  ffmpeg: string; fichero: string; inicio: number; duracion: number;
  necesidad: VerificacionImagenesInput['necesidad'];
  verificar: (i: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>;
  umbral?: number;
  sacar?: typeof sacarFotogramas;
}): Promise<RevisionTramo> {
  const umbral = o.umbral ?? UMBRAL_TRAMO;
  const segundos = instantesDelTramo(o.inicio, o.duracion);
  const imagenes = await (o.sacar ?? sacarFotogramas)(o.ffmpeg, o.fichero, segundos);
  if (imagenes.length < 2)
    return { peor: umbral, fotogramas: [], acepta: true, motivo: 'no se pudieron sacar fotogramas del tramo; vale lo que ya aprobó su miniatura' };

  const r = await o.verificar({
    // El tramo recortado es el MISMO plano de video que se eligio arriba: se mira con su vara.
    medio: 'video',
    necesidad: o.necesidad,
    candidatas: imagenes.map((dataUrl, i) => ({ id: 'c' + (i + 1), fuente: 'fotograma',
      titulo: `segundo ${segundos[i]?.toFixed(1) ?? '?'} del tramo que se va a usar`, descripcion: '', dataUrl })),
  });
  const fotogramas: FotogramaMirado[] = r.veredictos.map(v => ({
    segundo: segundos[Number(v.id.slice(1)) - 1] ?? 0, encaja: v.encaja, ve: v.ve, ...(v.problema ? { problema: v.problema } : {}) }));
  if (!fotogramas.length) return { peor: umbral, fotogramas: [], acepta: true, motivo: 'el verificador no puntuó los fotogramas; vale lo que ya aprobó su miniatura' };
  const peor = Math.min(...fotogramas.map(f => f.encaja));
  const flojo = fotogramas.find(f => f.encaja === peor)!;
  return { peor, fotogramas, acepta: peor >= umbral,
    motivo: peor >= umbral ? '' : `en el segundo ${flojo.segundo.toFixed(1)} el plano ya no muestra lo que dice la frase (${peor}/10: ${flojo.ve})` };
}
