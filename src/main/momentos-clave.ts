/**
 * MOMENTOS CLAVE (Fase 1) · De un vídeo largo de YouTube a 3–5 fragmentos candidatos.
 *
 * Flujo puro + transporte de Claude (mismo que `anthropicDirector`):
 *   1. `parsearSubtitulos(contenido, formato)`  -> bloques { inicio, fin, texto } en segundos
 *   2. `fundirBloques(bloques, 20)`             -> bloques de ~20 s para dar contexto compacto a Claude
 *   3. `partirEnTramos(bloques, 40, 2)`         -> ventanas de 40 min con solape de 2 min
 *   4. `pedirMomentos(tramo, opciones)`         -> pide a Claude JSON estricto con momentos + `verificar`
 *   5. `unirTramos(resultados, limite)`         -> quita duplicados por solape y deja los N mejores
 *   6. `validarMomentos(momentos, bloques, duracionTotal, { min, max })` -> ajusta a bordes y avisa
 *   7. `comandoDescargaTramo(url, inicio, fin, salida)` -> argumentos de yt-dlp (sin ejecutar)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import Anthropic from '@anthropic-ai/sdk';
import { BuildFailure } from './build/media';
import { buscarAgy, falloDeAgy, preguntarAgy } from './director/agy';
import { construirAjustes } from './ajustes-video';
import { buscarYtDlp, diaDe, enlaceValido, explicarErrorDescarga, redDe } from './descargas';

export interface BloqueSubtitulo {
  inicio: number;
  fin: number;
  texto: string;
}

export interface TramoSubtitulos {
  indice: number;
  inicio: number;
  fin: number;
  bloques: BloqueSubtitulo[];
}

export interface MomentoCandidato {
  inicio: number;
  fin: number;
  titulo: string;
  motivo: string;
  verificar: string[];
}

export interface MomentoValidado extends MomentoCandidato {
  inicioOriginal: number;
  finOriginal: number;
  duracion: number;
  avisos: string[];
  valido: boolean;
}

export type ClienteClaudeMensajes = Pick<Anthropic['messages'], 'stream'>;

export interface OpcionesPedirMomentos {
  apiKey?: string;
  proveedor?: string;
  modelo?: string;
  cliente?: ClienteClaudeMensajes;
  signal?: AbortSignal;
  minSegundos?: number;
  maxSegundos?: number;
  cantidad?: number;
  tituloVideo?: string;
}

export const MODELO_MOMENTOS_POR_DEFECTO = 'claude-sonnet-4-5';

const redondear = (n: number): number => Math.round(n * 1000) / 1000;

function decodificarEntidades(s: string): string {
  return s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function limpiarTextoSubtitulo(s: string): string {
  return decodificarEntidades(String(s || ''))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parsearMarcaTiempoVtt(marca: string): number {
  const m = marca.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/);
  if (!m) return NaN;
  const h = m[1] ? Number(m[1]) : 0;
  const min = Number(m[2]);
  const seg = Number(m[3]);
  const ms = m[4] ? Number(m[4].padEnd(3, '0')) : 0;
  return h * 3600 + min * 60 + seg + ms / 1000;
}

/**
 * Parsea subtítulos de YouTube en formato `json3` o `vtt` a bloques `{ inicio, fin, texto }` en segundos.
 */
export function parsearSubtitulos(contenido: string, formato: 'json3' | 'vtt'): BloqueSubtitulo[] {
  const textoCrudo = String(contenido || '').replace(/^\uFEFF/, '').trim();
  if (!textoCrudo) return [];

  if (formato === 'json3') {
    let datos: any;
    try {
      datos = JSON.parse(textoCrudo);
    } catch {
      throw new Error('Subtítulo json3 inválido: no se pudo parsear JSON.');
    }
    const eventos: any[] = Array.isArray(datos?.events) ? datos.events : [];
    const salida: BloqueSubtitulo[] = [];
    for (let i = 0; i < eventos.length; i++) {
      const ev = eventos[i];
      if (!ev || !Array.isArray(ev.segs) || ev.segs.length === 0) continue;
      const inicioMs = Number(ev.tStartMs);
      if (!Number.isFinite(inicioMs) || inicioMs < 0) continue;
      const texto = limpiarTextoSubtitulo(ev.segs.map((s: any) => String(s?.utf8 ?? '')).join(''));
      if (!texto) continue;

      let durMs = Number(ev.dDurationMs);
      if (!Number.isFinite(durMs) || durMs <= 0) {
        const sig = eventos.slice(i + 1).find((e) => Number.isFinite(Number(e?.tStartMs)) && Number(e.tStartMs) > inicioMs);
        durMs = sig ? Math.min(8000, Number(sig.tStartMs) - inicioMs) : 2000;
      }
      const inicio = redondear(inicioMs / 1000);
      const fin = redondear((inicioMs + Math.max(100, durMs)) / 1000);
      const prev = salida[salida.length - 1];
      if (prev && prev.texto === texto && Math.abs(prev.inicio - inicio) < 0.25) continue;
      salida.push({ inicio, fin, texto });
    }
    return salida;
  }

  if (formato === 'vtt') {
    const lineas = textoCrudo.split(/\r?\n/);
    const salida: BloqueSubtitulo[] = [];
    let i = 0;
    while (i < lineas.length) {
      const linea = lineas[i].trim();
      const arrow = linea.match(/^((?:\d+:)?\d{1,2}:\d{1,2}(?:[.,]\d{1,3})?)\s*-->\s*((?:\d+:)?\d{1,2}:\d{1,2}(?:[.,]\d{1,3})?)/);
      if (!arrow) {
        i++;
        continue;
      }
      const inicio = parsearMarcaTiempoVtt(arrow[1]);
      const fin = parsearMarcaTiempoVtt(arrow[2]);
      i++;
      const cuerpo: string[] = [];
      while (i < lineas.length && lineas[i].trim() !== '') {
        const limpia = limpiarTextoSubtitulo(lineas[i]);
        if (limpia) cuerpo.push(limpia);
        i++;
      }
      if (!Number.isFinite(inicio) || !Number.isFinite(fin) || fin <= inicio) continue;

      // Los VTT automáticos de YouTube repiten la línea anterior en el bloque siguiente.
      const prev = salida[salida.length - 1];
      let lineasUnicas = cuerpo;
      if (prev && lineasUnicas.length > 1 && prev.texto.endsWith(lineasUnicas[0])) {
        lineasUnicas = lineasUnicas.slice(1);
      }
      const texto = lineasUnicas.join(' ').replace(/\s+/g, ' ').trim();
      if (!texto) continue;
      if (prev && prev.texto === texto && inicio <= prev.fin + 0.25) {
        prev.fin = Math.max(prev.fin, redondear(fin));
        continue;
      }
      salida.push({ inicio: redondear(inicio), fin: redondear(fin), texto });
    }
    return salida;
  }

  throw new Error(`Formato de subtítulo no soportado: ${String(formato)}`);
}

/**
 * Funde bloques cortos consecutivos en bloques de ~`segundos` (por defecto 20 s) con su texto unido.
 */
export function fundirBloques(bloques: BloqueSubtitulo[], segundos = 20): BloqueSubtitulo[] {
  if (!Array.isArray(bloques) || bloques.length === 0) return [];
  const objetivo = Math.max(1, Number(segundos) || 20);
  const ordenados = [...bloques]
    .filter((b) => b && Number.isFinite(b.inicio) && Number.isFinite(b.fin) && b.fin > b.inicio && String(b.texto || '').trim())
    .sort((a, b) => a.inicio - b.inicio);
  if (ordenados.length === 0) return [];

  const fundidos: BloqueSubtitulo[] = [];
  let actual: BloqueSubtitulo = {
    inicio: redondear(ordenados[0].inicio),
    fin: redondear(ordenados[0].fin),
    texto: ordenados[0].texto.trim(),
  };

  for (let i = 1; i < ordenados.length; i++) {
    const b = ordenados[i];
    const durSiUne = b.fin - actual.inicio;
    const durActual = actual.fin - actual.inicio;
    if (durActual < objetivo && durSiUne <= objetivo * 1.35) {
      actual.fin = redondear(Math.max(actual.fin, b.fin));
      const txt = b.texto.trim();
      if (txt && !actual.texto.endsWith(txt)) {
        actual.texto = `${actual.texto} ${txt}`.replace(/\s+/g, ' ').trim();
      }
    } else {
      fundidos.push(actual);
      actual = { inicio: redondear(b.inicio), fin: redondear(b.fin), texto: b.texto.trim() };
    }
  }
  fundidos.push(actual);
  return fundidos;
}

/**
 * Divide una lista de bloques en tramos de `minutos` con solape de `solapeMin` minutos.
 */
export function partirEnTramos(bloques: BloqueSubtitulo[], minutos = 40, solapeMin = 2): TramoSubtitulos[] {
  if (!Array.isArray(bloques) || bloques.length === 0) return [];
  const ordenados = [...bloques].sort((a, b) => a.inicio - b.inicio);
  const ventana = Math.max(60, (Number(minutos) || 40) * 60);
  const solape = Math.max(0, Math.min(ventana / 2, (Number(solapeMin) || 0) * 60));
  const paso = Math.max(60, ventana - solape);

  const tMin = ordenados[0].inicio;
  const tMax = ordenados.reduce((m, b) => Math.max(m, b.fin), tMin);
  if (tMax - tMin <= ventana) {
    return [{ indice: 0, inicio: redondear(tMin), fin: redondear(tMax), bloques: ordenados }];
  }

  const tramos: TramoSubtitulos[] = [];
  let t = tMin;
  let idx = 0;
  while (t < tMax) {
    const finVentana = Math.min(tMax, t + ventana);
    const dentro = ordenados.filter((b) => b.fin > t && b.inicio < finVentana);
    if (dentro.length > 0) {
      tramos.push({
        indice: idx++,
        inicio: redondear(dentro[0].inicio),
        fin: redondear(dentro[dentro.length - 1].fin),
        bloques: dentro,
      });
    }
    if (finVentana >= tMax) break;
    t += paso;
  }
  return tramos;
}

/**
 * Valida momentos propuestos contra los bloques reales y la duración total del vídeo:
 *   - Ajusta `inicio` y `fin` al borde del bloque más cercano.
 *   - Comprueba que estén dentro de [0, duracionTotal], sobre bloques existentes,
 *     dentro de [min, max] segundos y sin solapes.
 *   - Devuelve cada momento con sus `avisos` y `valido`.
 */
export function validarMomentos(
  momentos: MomentoCandidato[],
  bloques: BloqueSubtitulo[],
  duracionTotal: number,
  limites: { min: number; max: number },
): MomentoValidado[] {
  if (!Array.isArray(momentos) || momentos.length === 0) return [];
  const ordenados = [...(bloques || [])].sort((a, b) => a.inicio - b.inicio);
  const minDur = Math.max(1, Number(limites?.min) || 30);
  const maxDur = Math.max(minDur, Number(limites?.max) || 120);
  const durVideo = Number.isFinite(duracionTotal) && duracionTotal > 0
    ? duracionTotal
    : ordenados.reduce((m, b) => Math.max(m, b.fin), 0);

  const bordeInicioMasCercano = (t: number): { valor: number; distancia: number } | null => {
    if (ordenados.length === 0) return null;
    let mejor = ordenados[0].inicio;
    let dist = Math.abs(mejor - t);
    for (const b of ordenados) {
      const d = Math.abs(b.inicio - t);
      if (d < dist) {
        dist = d;
        mejor = b.inicio;
      }
    }
    return { valor: redondear(mejor), distancia: dist };
  };

  const bordeFinMasCercano = (t: number, minFin: number): { valor: number; distancia: number } | null => {
    if (ordenados.length === 0) return null;
    let mejor = ordenados[ordenados.length - 1].fin;
    let dist = Infinity;
    for (const b of ordenados) {
      if (b.fin <= minFin) continue;
      const d = Math.abs(b.fin - t);
      if (d < dist) {
        dist = d;
        mejor = b.fin;
      }
    }
    if (!Number.isFinite(dist)) {
      const ultimo = ordenados[ordenados.length - 1].fin;
      return { valor: redondear(ultimo), distancia: Math.abs(ultimo - t) };
    }
    return { valor: redondear(mejor), distancia: dist };
  };

  const aceptados: Array<{ inicio: number; fin: number; titulo: string }> = [];
  const salida: MomentoValidado[] = [];

  for (const m of momentos) {
    const avisos: string[] = [];
    const iniOrig = Number(m.inicio);
    const finOrig = Number(m.fin);

    if (!Number.isFinite(iniOrig) || !Number.isFinite(finOrig) || finOrig <= iniOrig) {
      avisos.push('Rango de tiempos inválido (fin debe ser mayor que inicio).');
      salida.push({
        ...m,
        inicio: Number.isFinite(iniOrig) ? redondear(iniOrig) : 0,
        fin: Number.isFinite(finOrig) ? redondear(finOrig) : 0,
        inicioOriginal: iniOrig,
        finOriginal: finOrig,
        duracion: 0,
        avisos,
        valido: false,
      });
      continue;
    }

    if (iniOrig < 0 || finOrig > durVideo + 0.5) {
      avisos.push(`Fuera de la duración del vídeo (0s–${durVideo.toFixed(1)}s).`);
    }

    if (ordenados.length === 0) {
      avisos.push('No hay bloques de subtítulos para validar este momento.');
      salida.push({
        ...m,
        inicio: redondear(iniOrig),
        fin: redondear(finOrig),
        inicioOriginal: iniOrig,
        finOriginal: finOrig,
        duracion: redondear(finOrig - iniOrig),
        avisos,
        valido: false,
      });
      continue;
    }

    const tieneBloques = ordenados.some((b) => b.fin > iniOrig && b.inicio < finOrig);
    if (!tieneBloques) {
      avisos.push('El rango no coincide con ningún bloque de subtítulos existente.');
    }

    const iniClamped = Math.max(0, Math.min(durVideo, iniOrig));
    const finClamped = Math.max(iniClamped, Math.min(durVideo, finOrig));
    const snapIni = bordeInicioMasCercano(iniClamped);
    const inicio = snapIni ? snapIni.valor : redondear(iniClamped);
    const snapFin = bordeFinMasCercano(finClamped, inicio);
    const fin = snapFin ? Math.min(durVideo, snapFin.valor) : redondear(finClamped);

    const duracion = redondear(Math.max(0, fin - inicio));
    if (duracion < minDur) {
      avisos.push(`Duración demasiado corta (${duracion.toFixed(1)}s < mínimo ${minDur}s).`);
    } else if (duracion > maxDur) {
      avisos.push(`Duración demasiado larga (${duracion.toFixed(1)}s > máximo ${maxDur}s).`);
    }

    const solapeCon = aceptados.find((a) => inicio < a.fin && fin > a.inicio);
    if (solapeCon) {
      avisos.push(`Se solapa con el momento "${solapeCon.titulo}" (${solapeCon.inicio}s–${solapeCon.fin}s).`);
    }

    const valido = avisos.length === 0;
    if (valido) {
      aceptados.push({ inicio, fin, titulo: m.titulo });
    }
    salida.push({
      ...m,
      inicio,
      fin,
      inicioOriginal: iniOrig,
      finOriginal: finOrig,
      duracion,
      avisos,
      valido,
    });
  }

  return salida;
}

function leerJsonDelModelo(texto: string): unknown {
  const limpio = String(texto ?? '').replace(/^\uFEFF/, '').trim();
  const intentos: string[] = [limpio];
  const cerca = /```(?:json)?\s*([\s\S]*?)```/i.exec(limpio);
  if (cerca) intentos.push(cerca[1].trim());
  const aArr = limpio.indexOf('[');
  const bArr = limpio.lastIndexOf(']');
  if (aArr >= 0 && bArr > aArr) intentos.push(limpio.slice(aArr, bArr + 1));
  const aObj = limpio.indexOf('{');
  const bObj = limpio.lastIndexOf('}');
  if (aObj >= 0 && bObj > aObj) intentos.push(limpio.slice(aObj, bObj + 1));
  for (const intento of intentos) {
    if (!intento) continue;
    try {
      return JSON.parse(intento);
    } catch {
      /* probar siguiente */
    }
  }
  throw new Error('La respuesta no contiene un JSON válido.');
}

function validarRespuestaCandidatos(bruto: unknown): MomentoCandidato[] {
  const lista = Array.isArray(bruto)
    ? bruto
    : bruto && typeof bruto === 'object' && Array.isArray((bruto as any).momentos)
      ? (bruto as any).momentos
      : null;
  if (!lista) {
    throw new BuildFailure('PLAN_RESPONSE', 'Claude no devolvió un arreglo JSON de momentos clave.');
  }
  const salida: MomentoCandidato[] = [];
  for (const item of lista) {
    if (!item || typeof item !== 'object') {
      throw new BuildFailure('PLAN_RESPONSE', 'Elemento inválido dentro del JSON de momentos clave.');
    }
    const inicio = Number((item as any).inicio);
    const fin = Number((item as any).fin);
    const titulo = typeof (item as any).titulo === 'string' ? (item as any).titulo.trim() : '';
    const motivo = typeof (item as any).motivo === 'string' ? (item as any).motivo.trim() : '';
    const verificarRaw = (item as any).verificar;
    if (!Number.isFinite(inicio) || !Number.isFinite(fin) || inicio < 0 || fin <= inicio) {
      throw new BuildFailure('PLAN_RESPONSE', 'Un momento devuelto por Claude tiene tiempos inválidos.');
    }
    if (!titulo || !motivo) {
      throw new BuildFailure('PLAN_RESPONSE', 'Un momento devuelto por Claude no tiene título o motivo.');
    }
    if (!Array.isArray(verificarRaw) || verificarRaw.some((v) => typeof v !== 'string')) {
      throw new BuildFailure('PLAN_RESPONSE', 'El campo "verificar" debe ser una lista de textos.');
    }
    salida.push({
      inicio: redondear(inicio),
      fin: redondear(fin),
      titulo,
      motivo,
      verificar: verificarRaw.map((v) => v.trim()).filter(Boolean),
    });
  }
  return salida;
}

function construirPromptMomentos(tramo: TramoSubtitulos, minSeg: number, maxSeg: number, cantidad: number, tituloVideo?: string): {
  sistema: string;
  usuario: string;
} {
  const sistema = [
    'Eres un editor viral tipo OpusClip que selecciona los mejores fragmentos completos y de mayor retención de un vídeo largo de YouTube.',
    'Devuelve ÚNICAMENTE un arreglo JSON válido (sin texto antes ni después, sin comentarios).',
    'Formato exacto de cada elemento:',
    '{"inicio": 120.5, "fin": 275.0, "titulo": "Título corto con gancho", "motivo": "Por qué retiene: qué gancho abre, qué idea desarrolla y cómo cierra", "verificar": ["cifra, nombre, fecha o afirmación sin fuente que pueda venir mal por subtítulo automático"]}',
    `Reglas estrictas estilo OpusClip:`,
    `- Propone hasta ${cantidad} momentos que duren EXACTAMENTE entre ${minSeg} y ${maxSeg} segundos (NO devuelvas clips más cortos que ${minSeg}s).`,
    '- Cada clip DEBE ser una unidad completa y autocontenida: empieza en el inicio natural de una idea/pregunta/afirmación potente, desarrolla el argumento entero y termina en un remate o conclusión natural (NUNCA cortes a mitad de frase ni de historia).',
    '- Sin solaparse entre sí, usando solo tiempos existentes en los bloques proporcionados.',
    '- En "verificar", lista cualquier cifra, nombre propio, fecha o afirmación sin fuente que convenga comprobar antes de publicar (o [] si no hay ninguna).',
  ].join('\n');

  const lineas = tramo.bloques.map((b) => `[${b.inicio.toFixed(1)}-${b.fin.toFixed(1)}] ${b.texto}`);
  const cabecera = tituloVideo ? `Vídeo: ${tituloVideo}\n` : '';
  const usuario = `${cabecera}Tramo ${tramo.indice + 1} (${tramo.inicio.toFixed(1)}s–${tramo.fin.toFixed(1)}s):\n${lineas.join('\n')}`;
  return { sistema, usuario };
}

async function resolverClienteIA(o: {
  cliente?: ClienteClaudeMensajes;
  proveedor?: string;
  apiKey?: string;
  modelo?: string;
}): Promise<{ mensajes: ClienteClaudeMensajes; modelo: string }> {
  const proveedor = String(o.proveedor || '').trim().toLowerCase();
  if (o.cliente) {
    return { mensajes: o.cliente, modelo: o.modelo || MODELO_MOMENTOS_POR_DEFECTO };
  }
  const binarioAgy = buscarAgy();
  const usarAgy =
    proveedor === 'antigravity' ||
    (binarioAgy && proveedor !== 'anthropic');

  if (usarAgy) {
    if (!binarioAgy) {
      throw new BuildFailure('CREDENTIALS', 'No encuentro el comando `agy` (Antigravity) instalado en esta PC.');
    }
    const modRaw = String(o.modelo || '').trim();
    const modeloAgy =
      proveedor === 'antigravity' && modRaw && !modRaw.startsWith('deepseek')
        ? modRaw
        : 'gemini-4-hydrogen-medium';
    const mensajesAgy: ClienteClaudeMensajes = {
      stream(params: any) {
        const sistema = typeof params?.system === 'string' ? params.system : '';
        const msgs = Array.isArray(params?.messages) ? params.messages : [];
        const usuario = msgs.map((m: any) => (typeof m?.content === 'string' ? m.content : JSON.stringify(m?.content))).join('\n');
        const prompt = sistema ? `${sistema}\n\n${usuario}` : usuario;
        const pendiente = preguntarAgy({ binario: binarioAgy, modelo: modeloAgy, prompt, plazoMs: 180_000 });
        return {
          async finalMessage() {
            const r = await pendiente;
            const fallo = falloDeAgy(r, modeloAgy);
            if (fallo) throw new BuildFailure('DIRECTOR_ERROR', fallo.mensaje);
            return { id: undefined, model: modeloAgy, stop_reason: 'end_turn', content: [{ type: 'text', text: r.respuesta }] };
          },
        } as any;
      },
    };
    return { mensajes: mensajesAgy, modelo: modeloAgy };
  }

  const apiKey = o.apiKey ?? process.env.ANTHROPIC_API_KEY;
  const porCli = process.env.CIPHER_CLAUDE_TRANSPORTE === 'cli';
  if (!porCli && !apiKey) {
    if (binarioAgy) {
      return resolverClienteIA({ proveedor: 'antigravity', modelo: 'gemini-4-hydrogen-medium' });
    }
    throw new BuildFailure(
      'CREDENTIALS',
      'Falta ANTHROPIC_API_KEY o cambia el Motor IA a Antigravity (agy) para analizar sin créditos de Claude.',
    );
  }
  const modelo = o.modelo || process.env.CIPHER_CLAUDE_MODELO_DIRECTOR || MODELO_MOMENTOS_POR_DEFECTO;
  const mensajes: ClienteClaudeMensajes = porCli
    ? ((await import('./visuals/claude-cli')).clienteClaudeCli() as unknown as ClienteClaudeMensajes)
    : new Anthropic({ apiKey }).messages;
  return { mensajes, modelo };
}

/**
 * Pide los momentos clave de un tramo usando el motor elegido (Antigravity `agy`, Claude CLI o SDK).
 */
export async function pedirMomentos(
  tramo: TramoSubtitulos,
  opciones: OpcionesPedirMomentos = {},
): Promise<MomentoCandidato[]> {
  if (!tramo || !Array.isArray(tramo.bloques) || tramo.bloques.length === 0) return [];

  const { mensajes, modelo } = await resolverClienteIA({
    cliente: opciones.cliente,
    proveedor: opciones.proveedor,
    apiKey: opciones.apiKey,
    modelo: opciones.modelo,
  });

  const minSeg = Math.max(15, Number(opciones.minSegundos) || 45);
  const maxSeg = Math.max(minSeg, Number(opciones.maxSegundos) || 90);
  const cantidad = Math.max(1, Math.min(8, Number(opciones.cantidad) || 5));
  const { sistema, usuario } = construirPromptMomentos(tramo, minSeg, maxSeg, cantidad, opciones.tituloVideo);

  const flujo = mensajes.stream(
    {
      model: modelo,
      max_tokens: 4096,
      system: sistema,
      messages: [{ role: 'user', content: usuario }],
    },
    opciones.signal ? { signal: opciones.signal } : {},
  );

  const respuesta: any = await flujo.finalMessage();
  if (respuesta?.stop_reason === 'refusal') {
    throw new BuildFailure('PLAN_RESPONSE', 'Claude declinó analizar este tramo.');
  }
  if (respuesta?.stop_reason === 'max_tokens') {
    throw new BuildFailure('PLAN_RESPONSE', 'La respuesta de Claude se cortó por longitud.', true);
  }
  const contenido: any[] = Array.isArray(respuesta?.content) ? respuesta.content : [];
  const texto = contenido.filter((b: any) => b?.type === 'text').map((b: any) => String(b.text || '')).join('');

  let parsed: unknown;
  try {
    parsed = leerJsonDelModelo(texto);
  } catch {
    throw new BuildFailure('PLAN_RESPONSE', 'La respuesta de Claude para momentos clave no es JSON válido.');
  }
  return validarRespuestaCandidatos(parsed);
}

/**
 * Une los candidatos de varios tramos, elimina repetidos por solape y devuelve los `limite` mejores.
 */
export function unirTramos(
  resultados: Array<MomentoCandidato[] | MomentoCandidato>,
  limite = 5,
): MomentoCandidato[] {
  const todos: MomentoCandidato[] = [];
  for (const r of resultados || []) {
    if (Array.isArray(r)) todos.push(...r);
    else if (r) todos.push(r);
  }
  const validos = todos
    .filter((m) => m && Number.isFinite(m.inicio) && Number.isFinite(m.fin) && m.fin > m.inicio && m.titulo)
    .sort((a, b) => a.inicio - b.inicio);

  const puntaje = (m: MomentoCandidato): number => {
    const dur = m.fin - m.inicio;
    const bonoDur = dur >= 45 && dur <= 90 ? 20 : 0;
    return bonoDur + Math.min(40, (m.motivo || '').length / 3) + (m.titulo || '').length / 5;
  };

  const sinSolape: MomentoCandidato[] = [];
  for (const cand of validos) {
    const idxSolape = sinSolape.findIndex((x) => {
      const inter = Math.min(x.fin, cand.fin) - Math.max(x.inicio, cand.inicio);
      if (inter <= 0) return false;
      const menor = Math.min(x.fin - x.inicio, cand.fin - cand.inicio);
      return inter / Math.max(1, menor) >= 0.35;
    });
    if (idxSolape < 0) {
      sinSolape.push(cand);
    } else if (puntaje(cand) > puntaje(sinSolape[idxSolape])) {
      sinSolape[idxSolape] = cand;
    }
  }

  const tope = Math.max(1, Number(limite) || 5);
  const mejores = [...sinSolape]
    .sort((a, b) => puntaje(b) - puntaje(a))
    .slice(0, tope)
    .sort((a, b) => a.inicio - b.inicio);
  return mejores;
}

function formatearHHMMSS(segundos: number): string {
  const total = Math.max(0, Math.round(segundos));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(h)}:${p(m)}:${p(s)}`;
}

/**
 * Construye los argumentos de `yt-dlp` para bajar SOLO el tramo `[inicio, fin]` (no ejecuta nada).
 */
export function comandoDescargaTramo(
  url: string,
  inicio: number,
  fin: number,
  salida: string,
): string[] {
  const limpio = String(url || '').trim();
  if (!enlaceValido(limpio)) {
    throw new Error('El enlace tiene que ser una URL válida que empiece por https://');
  }
  if (!Number.isFinite(inicio) || !Number.isFinite(fin) || inicio < 0 || fin <= inicio) {
    throw new Error('Rango inválido para descargar el tramo (inicio >= 0 y fin > inicio).');
  }
  if (!String(salida || '').trim()) {
    throw new Error('Falta la ruta de salida para el tramo.');
  }

  const seccion = `*${formatearHHMMSS(inicio)}-${formatearHHMMSS(fin)}`;
  return [
    '--no-playlist',
    '--no-overwrites',
    '--newline',
    '--progress',
    '--retries', '2',
    '--fragment-retries', '2',
    '--download-sections', seccion,
    '--force-keyframes-at-cuts',
    '--format', 'bv+ba/b',
    '-S', 'res:1080',
    '--output', salida,
    limpio,
  ];
}

// ── FASE 2: EXTRACCIÓN DE SUBTÍTULOS, ANÁLISIS COMPLETO Y DESCARGA POR DÍA ──────────

export interface SubtitulosYoutube {
  url: string;
  titulo: string;
  duracion: number;
  idiomaOriginal: string;
  idioma: string;
  tipo: 'manual' | 'automatico';
  formato: 'json3' | 'vtt';
  miniatura: string | null;
  bloques: BloqueSubtitulo[];
}

export interface MomentoAnalizado extends MomentoValidado {
  transcripcion: string;
}

export interface ResultadoAnalisisMomentos {
  success: boolean;
  url: string;
  titulo?: string;
  duracion?: number;
  miniatura?: string | null;
  idioma?: string;
  tipoSubtitulo?: 'manual' | 'automatico';
  totalBloques?: number;
  totalTramos?: number;
  momentos?: MomentoAnalizado[];
  sinSubtitulos?: boolean;
  error?: string;
}

export interface MomentoDescargado {
  id: string;
  nombre: string;
  ruta: string;
  dia: string;
  bytes: number;
  url?: string;
  titulo?: string;
  inicio?: number;
  fin?: number;
  duracion?: number;
  motivo?: string;
  transcripcion?: string;
  verificar?: string[];
  creadoEn?: string;
}

export interface ResultadoDescargaMomento {
  success: boolean;
  item?: MomentoDescargado;
  carpeta?: string;
  error?: string;
}

function ejecutarProceso(
  bin: string,
  args: string[],
  onLinea?: (linea: string) => void,
  signal?: AbortSignal,
): Promise<{ stdout: string; stderr: string; code: number | null }> {
  return new Promise((resolve, reject) => {
    const hijo = spawn(bin, args, { windowsHide: true });
    let stdout = '';
    let stderr = '';
    const parar = () => {
      try { hijo.kill(); } catch { /* noop */ }
      reject(signal?.reason ?? new Error('Operación cancelada.'));
    };
    if (signal?.aborted) return parar();
    signal?.addEventListener('abort', parar, { once: true });

    const procesar = (chunk: Buffer | string, destino: 'out' | 'err') => {
      const txt = String(chunk);
      if (destino === 'out') stdout += txt;
      else stderr += txt;
      if (onLinea) {
        for (const l of txt.split(/\r?\n/)) {
          if (l.trim()) onLinea(l);
        }
      }
    };
    hijo.stdout.on('data', (d) => procesar(d, 'out'));
    hijo.stderr.on('data', (d) => procesar(d, 'err'));
    hijo.on('error', (err) => {
      signal?.removeEventListener('abort', parar);
      reject(err);
    });
    hijo.on('close', (code) => {
      signal?.removeEventListener('abort', parar);
      resolve({ stdout, stderr, code });
    });
  });
}

function extraerLineaErrorYtDlp(stderr: string, stdout: string): string {
  const lineas = `${stderr || ''}\n${stdout || ''}`.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const errs = lineas.filter((l) => /^ERROR:/i.test(l));
  return errs[errs.length - 1] || lineas[lineas.length - 1] || 'yt-dlp terminó con error sin detalle.';
}

function esIdiomaSubtituloPermitido(clave: string, idiomaOriginal: string): boolean {
  const k = String(clave || '').toLowerCase();
  const baseOrig = String(idiomaOriginal || '').toLowerCase().split('-')[0];
  if (baseOrig && (k === baseOrig || k.startsWith(`${baseOrig}-`))) return true;
  return k === 'es' || k.startsWith('es-') || k === 'en' || k.startsWith('en-');
}

export function elegirPistaSubtitulo(meta: {
  language?: string;
  subtitles?: Record<string, unknown>;
  automatic_captions?: Record<string, unknown>;
}): { lang: string; tipo: 'manual' | 'automatico' } | null {
  const idiomaOrig = String(meta?.language || '').trim().toLowerCase();
  const baseOrig = idiomaOrig.split('-')[0];
  const manuales = meta?.subtitles && typeof meta.subtitles === 'object' ? Object.keys(meta.subtitles) : [];
  const automaticos = meta?.automatic_captions && typeof meta.automatic_captions === 'object'
    ? Object.keys(meta.automatic_captions)
    : [];

  const filtrar = (lista: string[]) => lista.filter((k) => k !== 'live_chat' && esIdiomaSubtituloPermitido(k, idiomaOrig));
  const puntuar = (clave: string, esAuto: boolean): number => {
    const k = clave.toLowerCase();
    let p = esAuto ? 0 : 1000;
    if (baseOrig && (k === idiomaOrig || k === baseOrig || k === `${baseOrig}-orig` || k.startsWith(`${baseOrig}-`))) {
      p += 400;
    }
    if (k.endsWith('-orig')) p += 200;
    if (k === 'es' || k === 'es-orig' || k.startsWith('es-')) p += 100;
    else if (k === 'en' || k === 'en-orig' || k.startsWith('en-')) p += 50;
    p -= k.length * 0.5;
    return p;
  };

  const candidatos = [
    ...filtrar(manuales).map((lang) => ({ lang, tipo: 'manual' as const, score: puntuar(lang, false) })),
    ...filtrar(automaticos).map((lang) => ({ lang, tipo: 'automatico' as const, score: puntuar(lang, true) })),
  ].sort((a, b) => b.score - a.score);

  return candidatos[0] ? { lang: candidatos[0].lang, tipo: candidatos[0].tipo } : null;
}

/**
 * Extrae subtítulos reales de YouTube a una carpeta temporal (se limpia al terminar).
 * Sin fallback silencioso a Whisper: si no hay subtítulos, lanza error visible.
 */
export async function extraerSubtitulosYoutube(
  url: string,
  userData: string,
  opciones: { avisar?: (msg: string) => void; signal?: AbortSignal } = {},
): Promise<SubtitulosYoutube> {
  const limpio = String(url || '').trim();
  if (!enlaceValido(limpio)) {
    throw new Error('El enlace tiene que empezar por https://');
  }
  const yt = buscarYtDlp(userData);
  if (!yt) {
    throw new Error('No se encuentra yt-dlp.exe en las carpetas de CIPHER.');
  }

  opciones.avisar?.('Leyendo información y subtítulos disponibles del vídeo…');
  const metaRes = await ejecutarProceso(
    yt,
    ['--no-playlist', '--skip-download', '--dump-single-json', '--no-warnings', limpio],
    undefined,
    opciones.signal,
  );
  if (metaRes.code !== 0) {
    const raw = extraerLineaErrorYtDlp(metaRes.stderr, metaRes.stdout);
    throw new Error(explicarErrorDescarga(raw, redDe(limpio)));
  }

  let meta: any;
  try {
    meta = JSON.parse(metaRes.stdout);
  } catch {
    throw new Error('No se pudo leer la información del vídeo devuelta por yt-dlp.');
  }

  const pista = elegirPistaSubtitulo(meta);
  if (!pista) {
    const err = new Error(
      'Este vídeo no tiene subtítulos manuales ni automáticos disponibles. No se hace fallback silencioso a Whisper: habría que transcribir solo el fragmento elegido con Whisper.',
    );
    (err as any).sinSubtitulos = true;
    throw err;
  }

  const dirTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-mc-sub-'));
  try {
    opciones.avisar?.(`Bajando subtítulos (${pista.lang} · ${pista.tipo})…`);
    const subRes = await ejecutarProceso(
      yt,
      [
        '--no-playlist',
        '--skip-download',
        pista.tipo === 'manual' ? '--write-subs' : '--write-auto-subs',
        '--sub-langs', pista.lang,
        '--sub-format', 'json3/vtt',
        '--output', path.join(dirTmp, 'sub.%(ext)s'),
        limpio,
      ],
      undefined,
      opciones.signal,
    );
    if (subRes.code !== 0) {
      const raw = extraerLineaErrorYtDlp(subRes.stderr, subRes.stdout);
      throw new Error(explicarErrorDescarga(raw, redDe(limpio)));
    }

    const archivos = fs.readdirSync(dirTmp).filter((f) => /\.(json3|vtt)$/i.test(f));
    if (archivos.length === 0) {
      const err = new Error(
        'yt-dlp no generó subtítulos para este vídeo. Habría que transcribir solo el fragmento elegido con Whisper.',
      );
      (err as any).sinSubtitulos = true;
      throw err;
    }

    const elegido = archivos.find((f) => /\.json3$/i.test(f)) || archivos[0];
    const formato: 'json3' | 'vtt' = /\.json3$/i.test(elegido) ? 'json3' : 'vtt';
    const contenido = fs.readFileSync(path.join(dirTmp, elegido), 'utf8');
    const bloques = parsearSubtitulos(contenido, formato);
    if (bloques.length === 0) {
      const err = new Error('Los subtítulos descargados quedaron vacíos. Habría que transcribir solo el fragmento con Whisper.');
      (err as any).sinSubtitulos = true;
      throw err;
    }

    const durMeta = Number(meta.duration) || 0;
    const durBloques = bloques[bloques.length - 1].fin;
    return {
      url: limpio,
      titulo: String(meta.title || 'Vídeo de YouTube'),
      duracion: durMeta > 0 ? durMeta : durBloques,
      idiomaOriginal: String(meta.language || ''),
      idioma: pista.lang,
      tipo: pista.tipo,
      formato,
      miniatura: typeof meta.thumbnail === 'string' ? meta.thumbnail : null,
      bloques,
    };
  } finally {
    try { fs.rmSync(dirTmp, { recursive: true, force: true }); } catch { /* noop */ }
  }
}

/**
 * Flujo completo de análisis: subtítulos -> bloques de 20 s -> tramos de 40 min con solape ->
 * Claude por cada tramo -> unión sin duplicados -> validación con transcripción de cada momento.
 */
export async function analizarMomentosYoutube(opciones: {
  url: string;
  userData: string;
  minSegundos?: number;
  maxSegundos?: number;
  cantidad?: number;
  proveedor?: string;
  apiKey?: string;
  modelo?: string;
  cliente?: ClienteClaudeMensajes;
  extraerSubtitulos?: (url: string) => Promise<SubtitulosYoutube>;
  avisar?: (msg: string) => void;
  signal?: AbortSignal;
}): Promise<ResultadoAnalisisMomentos> {
  const url = String(opciones.url || '').trim();
  try {
    const subs = opciones.extraerSubtitulos
      ? await opciones.extraerSubtitulos(url)
      : await extraerSubtitulosYoutube(url, opciones.userData, { avisar: opciones.avisar, signal: opciones.signal });

    const fundidos = fundirBloques(subs.bloques, 20);
    const tramos = partirEnTramos(fundidos, 40, 2);
    const minSeg = Math.max(15, Number(opciones.minSegundos) || 45);
    const maxSeg = Math.max(minSeg, Number(opciones.maxSegundos) || 90);
    const cantidad = Math.max(1, Math.min(8, Number(opciones.cantidad) || 5));

    const resultadosTramos: MomentoCandidato[][] = [];
    for (let i = 0; i < tramos.length; i++) {
      const etiquetaMotor = opciones.proveedor === 'antigravity' ? 'Antigravity' : 'Claude';
      opciones.avisar?.(`Buscando momentos clave con ${etiquetaMotor} (tramo ${i + 1}/${tramos.length})…`);
      const cands = await pedirMomentos(tramos[i], {
        proveedor: opciones.proveedor,
        apiKey: opciones.apiKey,
        modelo: opciones.modelo,
        cliente: opciones.cliente,
        signal: opciones.signal,
        minSegundos: minSeg,
        maxSegundos: maxSeg,
        cantidad,
        tituloVideo: subs.titulo,
      });
      resultadosTramos.push(cands);
    }

    const unidos = unirTramos(resultadosTramos, cantidad);
    const validados = validarMomentos(unidos, fundidos, subs.duracion, { min: minSeg, max: maxSeg });
    const momentos: MomentoAnalizado[] = validados.map((m) => {
      const textoTramo = subs.bloques
        .filter((b) => b.fin > m.inicio && b.inicio < m.fin)
        .map((b) => b.texto)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      return { ...m, transcripcion: textoTramo };
    });

    opciones.avisar?.(`Listo: ${momentos.length} momentos clave encontrados.`);
    return {
      success: true,
      url: subs.url,
      titulo: subs.titulo,
      duracion: subs.duracion,
      miniatura: subs.miniatura,
      idioma: subs.idioma,
      tipoSubtitulo: subs.tipo,
      totalBloques: subs.bloques.length,
      totalTramos: tramos.length,
      momentos,
    };
  } catch (err: any) {
    return {
      success: false,
      url,
      sinSubtitulos: Boolean(err?.sinSubtitulos),
      error: String(err?.message || err || 'No se pudieron analizar los momentos clave.'),
    };
  }
}

/** Carpeta diaria de momentos descargados: `<userData>/descargas/momentos/YYYY-MM-DD`. */
export function carpetaMomentosPorDia(userData: string, fecha = new Date()): string {
  const destino = path.join(userData, 'descargas', 'momentos', diaDe(fecha));
  fs.mkdirSync(destino, { recursive: true });
  return destino;
}

function slugSeguro(texto: string): string {
  const limpio = String(texto || 'momento')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return limpio || 'momento';
}

/**
 * Descarga SOLO el tramo `[inicio, fin]` del vídeo de YouTube dentro de `descargas/momentos/YYYY-MM-DD`
 * y guarda un `.meta.json` al lado con el título, tiempos y transcripción para poder reproducirlo y
 * reutilizarlo más adelante.
 */
export async function descargarTramoMomento(opciones: {
  url: string;
  inicio: number;
  fin: number;
  titulo?: string;
  motivo?: string;
  transcripcion?: string;
  verificar?: string[];
  userData: string;
  ffmpeg?: string;
  fecha?: Date;
  avisar?: (msg: string) => void;
  signal?: AbortSignal;
}): Promise<ResultadoDescargaMomento> {
  const url = String(opciones.url || '').trim();
  try {
    if (!enlaceValido(url)) {
      return { success: false, error: 'El enlace tiene que empezar por https://' };
    }
    const yt = buscarYtDlp(opciones.userData);
    if (!yt) {
      return { success: false, error: 'No se encuentra yt-dlp.exe' };
    }

    const ahora = opciones.fecha ?? new Date();
    const carpeta = carpetaMomentosPorDia(opciones.userData, ahora);
    const p = (n: number) => String(n).padStart(2, '0');
    const sello = `${ahora.getFullYear()}${p(ahora.getMonth() + 1)}${p(ahora.getDate())}-${p(ahora.getHours())}${p(ahora.getMinutes())}${p(ahora.getSeconds())}`;
    const slug = slugSeguro(opciones.titulo || 'momento');
    const base = `${sello}-${slug}-${Math.round(opciones.inicio)}s-${Math.round(opciones.fin)}s`;
    const plantilla = path.join(carpeta, `${base}.%(ext)s`);

    const argsBase = comandoDescargaTramo(url, opciones.inicio, opciones.fin, plantilla);
    // Para descargar rápido sin que YouTube estrangule el seek de FFmpeg ni re-codifique AV1:
    // preferimos HLS (`protocol^=m3u8`, descarga solo los segmentos de 5s del tramo a ~6x tiempo real)
    // y omitimos `--force-keyframes-at-cuts` en la bajada directa (evita re-codificar AV1 durante minutos).
    const args: string[] = [];
    for (let i = 0; i < argsBase.length - 1; i++) {
      if (argsBase[i] === '--force-keyframes-at-cuts') continue;
      if (argsBase[i] === '--format' && i + 1 < argsBase.length - 1) {
        args.push('--format', 'bv[protocol^=m3u8][height<=1080]+ba[protocol^=m3u8]/bv[vcodec^=avc1][height<=1080]+ba[ext=m4a]/bv+ba/b');
        i++;
        continue;
      }
      args.push(argsBase[i]);
    }
    const urlFinal = argsBase[argsBase.length - 1];
    args.push('--merge-output-format', 'mp4', '--print', 'after_move:__RUTA__%(filepath)s');
    if (opciones.ffmpeg) args.push('--ffmpeg-location', opciones.ffmpeg);
    args.push(urlFinal);

    opciones.avisar?.(`Descargando tramo ${formatearHHMMSS(opciones.inicio)}–${formatearHHMMSS(opciones.fin)}…`);
    let rutaFinal = '';
    const res = await ejecutarProceso(
      yt,
      args,
      (linea) => {
        if (linea.startsWith('__RUTA__')) {
          rutaFinal = linea.slice(8).trim();
          return;
        }
        const pct = linea.match(/\[download\]\s+(\d{1,3}(?:\.\d)?)%/);
        if (pct) {
          opciones.avisar?.(`Descargando tramo (${pct[1]}%)…`);
          return;
        }
        const tm = linea.match(/time=(\d{2}:\d{2}:\d{2})/);
        if (tm) opciones.avisar?.(`Descargando tramo (${tm[1]})…`);
      },
      opciones.signal,
    );

    if (!rutaFinal) {
      const hallado = fs.readdirSync(carpeta).find((f) => f.startsWith(base) && !/\.(json|part|ytdl)$/i.test(f));
      if (hallado) rutaFinal = path.join(carpeta, hallado);
    }

    if (res.code !== 0 || !rutaFinal || !fs.existsSync(rutaFinal)) {
      const raw = extraerLineaErrorYtDlp(res.stderr, res.stdout);
      return { success: false, error: explicarErrorDescarga(raw, redDe(url)) };
    }

    const stats = fs.statSync(rutaFinal);
    const duracion = redondear(Math.max(0, opciones.fin - opciones.inicio));
    const metaData = {
      url,
      titulo: opciones.titulo || path.basename(rutaFinal),
      inicio: redondear(opciones.inicio),
      fin: redondear(opciones.fin),
      duracion,
      motivo: opciones.motivo || '',
      transcripcion: opciones.transcripcion || '',
      verificar: Array.isArray(opciones.verificar) ? opciones.verificar : [],
      creadoEn: ahora.toISOString(),
    };
    try {
      fs.writeFileSync(`${rutaFinal}.meta.json`, JSON.stringify(metaData, null, 2), 'utf8');
    } catch { /* metadata opcional */ }

    const item: MomentoDescargado = {
      id: path.basename(rutaFinal),
      nombre: path.basename(rutaFinal),
      ruta: rutaFinal,
      dia: diaDe(ahora),
      bytes: stats.size,
      ...metaData,
    };
    opciones.avisar?.(`Tramo guardado: ${item.nombre}`);
    return { success: true, item, carpeta };
  } catch (err: any) {
    return { success: false, error: String(err?.message || err || 'Error al descargar el tramo.') };
  }
}

/** Lista los momentos descargados guardados por día (más nuevos primero). */
export function listarMomentosDescargados(userData: string): MomentoDescargado[] {
  const raiz = path.join(userData, 'descargas', 'momentos');
  const salida: MomentoDescargado[] = [];
  let dias: string[] = [];
  try {
    dias = fs.readdirSync(raiz).sort().reverse();
  } catch {
    return salida;
  }

  for (const dia of dias) {
    const dirDia = path.join(raiz, dia);
    let archivos: string[] = [];
    try {
      archivos = fs.readdirSync(dirDia).sort().reverse();
    } catch {
      continue;
    }
    for (const f of archivos) {
      if (/\.(json|part|ytdl|jpg|jpeg|png)$/i.test(f)) continue;
      const ruta = path.join(dirDia, f);
      let bytes = 0;
      try { bytes = fs.statSync(ruta).size; } catch { continue; }
      let meta: any = {};
      try {
        const metaPath = `${ruta}.meta.json`;
        if (fs.existsSync(metaPath)) meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      } catch { /* sin metadata */ }
      salida.push({
        id: `${dia}/${f}`,
        nombre: f,
        ruta,
        dia,
        bytes,
        ...(meta.url ? { url: String(meta.url) } : {}),
        ...(meta.titulo ? { titulo: String(meta.titulo) } : {}),
        ...(Number.isFinite(Number(meta.inicio)) ? { inicio: Number(meta.inicio) } : {}),
        ...(Number.isFinite(Number(meta.fin)) ? { fin: Number(meta.fin) } : {}),
        ...(Number.isFinite(Number(meta.duracion)) ? { duracion: Number(meta.duracion) } : {}),
        ...(meta.motivo ? { motivo: String(meta.motivo) } : {}),
        ...(meta.transcripcion ? { transcripcion: String(meta.transcripcion) } : {}),
        ...(Array.isArray(meta.verificar) ? { verificar: meta.verificar } : {}),
        ...(meta.creadoEn ? { creadoEn: String(meta.creadoEn) } : {}),
      });
    }
  }
  return salida;
}

// ── FASE 4: GANCHO + CIERRE CRÍTICO CON CONCLUSIONES Y PARALELISMOS ─────────────────

export interface GuionCriticoMomento {
  gancho: string;
  cierreCritico: string;
  conclusiones: string[];
  paralelismos: string[];
}

export interface ResultadoGuionCritico {
  success: boolean;
  guion?: GuionCriticoMomento;
  datosInvestigados?: number;
  error?: string;
}

export interface ResultadoEnsambladoComentario {
  success: boolean;
  rutaAudio?: string;
  rutaClipMudo?: string;
  durGancho?: number;
  durClip?: number;
  durCierre?: number;
  durTotal?: number;
  error?: string;
}

function validarGuionCritico(bruto: unknown): GuionCriticoMomento {
  if (!bruto || typeof bruto !== 'object') {
    throw new BuildFailure('PLAN_RESPONSE', 'Claude no devolvió un objeto JSON válido para el guion crítico.');
  }
  const obj = bruto as any;
  const gancho = typeof obj.gancho === 'string' ? obj.gancho.trim() : '';
  const cierreCritico = typeof obj.cierreCritico === 'string' ? obj.cierreCritico.trim() : '';
  const conclusiones = Array.isArray(obj.conclusiones)
    ? obj.conclusiones.filter((x: unknown) => typeof x === 'string').map((x: string) => x.trim()).filter(Boolean)
    : [];
  const paralelismos = Array.isArray(obj.paralelismos)
    ? obj.paralelismos.filter((x: unknown) => typeof x === 'string').map((x: string) => x.trim()).filter(Boolean)
    : [];
  if (!gancho || !cierreCritico) {
    throw new BuildFailure('PLAN_RESPONSE', 'El guion crítico devuelto por Claude no contiene "gancho" o "cierreCritico".');
  }
  return { gancho, cierreCritico, conclusiones, paralelismos };
}

/**
 * Genera el gancho inicial + el cierre crítico (con conclusiones, paralelismos y explicación
 * propia que aporte valor real) a partir de la transcripción del fragmento elegido.
 */
export async function generarGuionCriticoMomento(opciones: {
  titulo: string;
  transcripcion: string;
  duracionFragmento: number;
  instruccionUsuario?: string;
  investigar?: boolean;
  proveedor?: string;
  apiKey?: string;
  modelo?: string;
  cliente?: ClienteClaudeMensajes;
  avisar?: (msg: string) => void;
  signal?: AbortSignal;
}): Promise<ResultadoGuionCritico> {
  try {
    const transcripcion = String(opciones.transcripcion || '').trim();
    if (!transcripcion) {
      return { success: false, error: 'Falta la transcripción del fragmento para generar el análisis crítico.' };
    }
    const { mensajes, modelo } = await resolverClienteIA({
      cliente: opciones.cliente,
      proveedor: opciones.proveedor,
      apiKey: opciones.apiKey,
      modelo: opciones.modelo,
    });

    // Investigación web real (hechos + paralelismos verificados) usando el motor elegido (Antigravity/Claude)
    let bloqueDosier = '';
    let datosInvestigados = 0;
    if (opciones.investigar && !opciones.cliente) {
      try {
        opciones.avisar?.('Investigando datos reales y paralelismos sobre el tema…');
        const I = await import('./investigar');
        const { clavesSerper } = await import('./claves-serper');
        const serper = clavesSerper();
        const brave = process.env.BRAVE_API_KEY;
        if (serper.length > 0 || brave) {
          const pedirIA = async (sistemaInv: string, promptInv: string, maxTokens: number) => {
            const flujoInv = mensajes.stream(
              { model: modelo, max_tokens: maxTokens, system: sistemaInv, messages: [{ role: 'user', content: promptInv }] },
              opciones.signal ? { signal: opciones.signal } : {},
            );
            const rInv: any = await flujoInv.finalMessage();
            const cont: any[] = Array.isArray(rInv?.content) ? rInv.content : [];
            const txt = cont.filter((b: any) => b?.type === 'text').map((b: any) => String(b.text || '')).join('');
            return { texto: txt, proveedor: opciones.proveedor || 'claude' };
          };
          const temaInv = `${opciones.titulo || 'Tema del vídeo'}. ${transcripcion.slice(0, 500)}`;
          const rInv = await I.investigar({
            tema: temaInv,
            tipoDeInformacion: I.TIPOS_MI_ESTILO,
            vinculo: true,
            breve: true,
            buscar: I.buscadorWeb({ serper, brave }),
            pedirIA,
          });
          if (rInv.success && rInv.dosier && rInv.dosier.datos.length > 0) {
            datosInvestigados = rInv.dosier.datos.length;
            const lineasDatos = rInv.dosier.datos
              .slice(0, 12)
              .map((d: any, i: number) => `${i + 1}. ${d.dato}${d.cita ? ` (cita: "${d.cita}")` : ''}`)
              .join('\n');
            bloqueDosier = `\n\nDOSIER DE DATOS REALES Y PARALELISMOS VERIFICADOS (úsalos para argumentar con rigor y aportar valor nuevo):\n${lineasDatos}`;
            opciones.avisar?.(`Investigación lista: ${datosInvestigados} datos verificados encontrados.`);
          }
        }
      } catch {
        // Si falla la investigación web, continuamos redactando con la transcripción sin bloquear
      }
    }

    opciones.avisar?.('Redactando gancho y cierre crítico con conclusiones y paralelismos…');
    const durFrag = Math.max(30, Math.min(180, Math.round(Number(opciones.duracionFragmento) || 60)));
    const palabrasObjetivo = Math.round(durFrag * 2.4);

    const sistema = [
      'Eres un guionista experto en retención viral y análisis crítico transformador para YouTube y redes.',
      'Tu misión es abrir con un GANCHO irresistible y cerrar con un análisis original que aporte VALOR REAL (nunca relleno ni resumen vacío).',
      'Devuelve ÚNICAMENTE un objeto JSON válido (sin texto fuera del JSON) con este formato exacto:',
      '{',
      '  "gancho": "UNA sola frase cortante y directa (MÁXIMO 3 a 5 segundos, 8 a 14 palabras) que abra curiosidad o contraste fuerte al instante. NUNCA pases de 14 palabras, NUNCA saludes, NUNCA digas hoy vamos a ver, NUNCA hagas spoiler del remate.",',
      `  "cierreCritico": "Guion hablado de aproximadamente ${palabrasObjetivo} palabras en español natural y directo: saca conclusiones propias, hace 1 o 2 paralelismos concretos con otros casos o realidades, y da una explicación crítica sustanciosa que aporte valor real al espectador.",`,
      '  "conclusiones": ["Conclusión clave 1", "Conclusión clave 2"],',
      '  "paralelismos": ["Paralelismo concreto 1"]',
      '}',
      'Reglas para narración con voz clonada: escribe para ser LEÍDO EN VOZ ALTA, sin emojis, sin asteriscos, sin etiquetas HTML/SSML, sin títulos internos ni listas con viñetas dentro de "gancho" ni "cierreCritico". Si aparecen marcas o términos en inglés difíciles de pronunciar en español, escríbelos de forma natural para que la voz los pronuncie bien.',
    ].join('\n');

    const extra = opciones.instruccionUsuario?.trim()
      ? `\nEnfoque pedido por el creador: ${opciones.instruccionUsuario.trim()}`
      : '';
    const usuario = `Título del fragmento: ${opciones.titulo || 'Fragmento de YouTube'}\nDuración del fragmento: ${durFrag} segundos${extra}\n\nTranscripción real del fragmento:\n${transcripcion}${bloqueDosier}`;

    const flujo = mensajes.stream(
      {
        model: modelo,
        max_tokens: 4096,
        system: sistema,
        messages: [{ role: 'user', content: usuario }],
      },
      opciones.signal ? { signal: opciones.signal } : {},
    );
    const respuesta: any = await flujo.finalMessage();
    if (respuesta?.stop_reason === 'refusal') {
      throw new BuildFailure('PLAN_RESPONSE', 'El motor declinó generar el análisis crítico.');
    }
    const contenido: any[] = Array.isArray(respuesta?.content) ? respuesta.content : [];
    const texto = contenido.filter((b: any) => b?.type === 'text').map((b: any) => String(b.text || '')).join('');

    let parsed: unknown;
    try {
      parsed = leerJsonDelModelo(texto);
    } catch {
      throw new BuildFailure('PLAN_RESPONSE', 'La respuesta para el guion crítico no es JSON válido.');
    }
    const guion = validarGuionCritico(parsed);
    return { success: true, guion, ...(datosInvestigados > 0 ? { datosInvestigados } : {}) };
  } catch (err: any) {
    return { success: false, error: String(err?.message || err || 'No se pudo generar el guion crítico.') };
  }
}

async function medirDuracionMedia(ruta: string): Promise<number> {
  const res = await ejecutarProceso('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    ruta,
  ]);
  const d = parseFloat(res.stdout.trim());
  if (!Number.isFinite(d) || d <= 0) throw new Error(`No se pudo medir la duración de ${path.basename(ruta)}`);
  return redondear(d);
}

/**
 * Une en una sola pista maestra de audio (44.1 kHz estéreo MP3):
 *   1) Gancho (voz clonada) + 2) Audio del fragmento de YouTube + 3) Cierre crítico (voz clonada)
 * y devuelve las duraciones exactas de cada bloque para colocar el fragmento en el punto exacto del timeline.
 */
export async function ensamblarAudioComentarioCritico(opciones: {
  projectPath: string;
  rutaGanchoAudio: string;
  rutaClipVideo: string;
  rutaCierreAudio: string;
  /** Modo espejo horizontal (`hflip`) sobre el clip de YouTube — siempre manual (por defecto false). */
  espejo?: boolean;
}): Promise<ResultadoEnsambladoComentario> {
  try {
    const { projectPath, rutaGanchoAudio, rutaClipVideo, rutaCierreAudio } = opciones;
    if (!fs.existsSync(rutaGanchoAudio)) return { success: false, error: 'No existe el audio del gancho.' };
    if (!fs.existsSync(rutaClipVideo)) return { success: false, error: 'No existe el vídeo del fragmento.' };
    if (!fs.existsSync(rutaCierreAudio)) return { success: false, error: 'No existe el audio del cierre crítico.' };

    const dirVoices = path.join(projectPath, 'materiales', 'voices');
    fs.mkdirSync(dirVoices, { recursive: true });
    const salida = path.join(dirVoices, `comentario-critico-${Date.now()}.mp3`);

    const [durGancho, durClipOrig, durCierre] = await Promise.all([
      medirDuracionMedia(rutaGanchoAudio),
      medirDuracionMedia(rutaClipVideo),
      medirDuracionMedia(rutaCierreAudio),
    ]);

    // Transformación sutil y estable SIEMPRE en el fragmento de YouTube:
    // - Velocidad +3.02% (1.015 * 1.015) + cambio de tono +1.5% casi imperceptible + EQ cálido + loudnorm
    // - Misma velocidad exacta en vídeo (`setpts=PTS/1.030225`) para mantener sincronización 0.000s
    const factorTono = 1.015;
    const factorTempo = 1.015;
    const factorVelocidadTotal = factorTono * factorTempo; // 1.030225
    const pausaSeg = 0.4;
    const filterComplex = [
      `[0:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=${pausaSeg}[a0]`,
      `[1:a]aresample=44100,asetrate=${Math.round(44100 * factorTono)},aresample=44100,atempo=${factorTempo},highpass=f=65,equalizer=f=3200:t=q:w=1.5:g=1.5,aformat=sample_fmts=fltp:channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=${pausaSeg}[a1]`,
      '[2:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11[a2]',
      '[a0][a1][a2]concat=n=3:v=0:a=1[aout]',
    ].join(';');

    const res = await ejecutarProceso('ffmpeg', [
      '-y', '-v', 'error',
      '-i', rutaGanchoAudio,
      '-i', rutaClipVideo,
      '-i', rutaCierreAudio,
      '-filter_complex', filterComplex,
      '-map', '[aout]',
      '-c:a', 'libmp3lame',
      '-b:a', '192k',
      salida,
    ]);
    if (res.code !== 0 || !fs.existsSync(salida)) {
      return { success: false, error: `FFmpeg falló al ensamblar el audio: ${res.stderr.slice(0, 200)}` };
    }
    const durTotal = await medirDuracionMedia(salida);

    // Crear copia muda del fragmento para Video v1 con:
    // - Misma velocidad exacta (`setpts=PTS/1.030225`) para 0.000s de desfase labial
    // - Filtro sutil oscuro/opaco editorial (`eq` + `vignette`) estable siempre
    // - Modo espejo (`hflip`) SOLO si el usuario lo pidió manualmente (`opciones.espejo`)
    let rutaClipMudo: string | undefined;
    let durClipReal = redondear(durClipOrig / factorVelocidadTotal);
    try {
      const dirOrig = path.join(projectPath, 'materiales', 'originales');
      fs.mkdirSync(dirOrig, { recursive: true });
      const mudo = path.join(dirOrig, `yt-mudo-${Date.now()}.mp4`);
      const filtrosVideo = [
        `setpts=PTS/${factorVelocidadTotal.toFixed(6)}`,
        ...(opciones.espejo ? ['hflip'] : []),
        'eq=brightness=-0.06:contrast=1.07:saturation=0.92',
        'vignette=PI/5',
        'format=yuv420p',
      ];
      const rMudo = await ejecutarProceso('ffmpeg', [
        '-y', '-v', 'error',
        '-i', rutaClipVideo,
        '-an',
        '-vf', filtrosVideo.join(','),
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '19',
        '-movflags', '+faststart',
        mudo,
      ]);
      if (rMudo.code === 0 && fs.existsSync(mudo)) {
        rutaClipMudo = mudo;
        durClipReal = await medirDuracionMedia(mudo);
      }
    } catch { /* si falla, se usa el clip original */ }

    return {
      success: true,
      rutaAudio: salida,
      ...(rutaClipMudo ? { rutaClipMudo } : {}),
      durGancho: redondear(durGancho + pausaSeg),
      durClip: redondear(durClipReal + pausaSeg),
      durCierre,
      durTotal,
    };
  } catch (err: any) {
    return { success: false, error: String(err?.message || err || 'No se pudo ensamblar el audio.') };
  }
}

// ── BLOQUE 1: EDICIÓN RÁPIDA DE CLIP (RECORTE, ZOOM, ESPEJO, CROP) + PORCENTAJES ESCRITOS ──

async function medirDimensionesMedia(ruta: string): Promise<{ width: number; height: number }> {
  try {
    const res = await ejecutarProceso('ffprobe', [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height',
      '-of', 'csv=p=0:s=x',
      ruta,
    ]);
    const m = res.stdout.trim().match(/^(\d+)x(\d+)/);
    if (m) {
      const w = Math.max(2, Math.round(Number(m[1]) / 2) * 2);
      const h = Math.max(2, Math.round(Number(m[2]) / 2) * 2);
      return { width: w, height: h };
    }
  } catch { /* fallback 1080x1920 */ }
  return { width: 1080, height: 1920 };
}

export interface OpcionesEditarClipMomento {
  rutaOrigen: string;
  userData: string;
  desde?: number;
  hasta?: number;
  zoom?: number;
  panXFrac?: number;
  panYFrac?: number;
  crop?: { left: number; top: number; right: number; bottom: number } | null;
  espejo?: boolean;
  formato?: 'original' | '16:9' | '9:16';
  titulo?: string;
  motivo?: string;
  transcripcion?: string;
  url?: string;
  verificar?: string[];
  fecha?: Date;
}

/**
 * Aplica recorte inicio/fin, crop libre, zoom, desplazamiento (pan), modo espejo y/o formato 16:9 / 9:16
 * sobre un clip descargado y lo guarda como nuevo MP4 en `descargas/momentos/AAAA-MM-DD/` con su `.meta.json`.
 */
export async function editarClipMomento(opciones: OpcionesEditarClipMomento): Promise<ResultadoDescargaMomento> {
  try {
    const origen = String(opciones.rutaOrigen || '').trim();
    if (!origen || !fs.existsSync(origen)) {
      return { success: false, error: 'No se encontró el archivo del clip original.' };
    }
    const durOrig = await medirDuracionMedia(origen);
    const desde = Math.max(0, Math.min(durOrig - 0.5, Number(opciones.desde) || 0));
    const hastaRaw = Number(opciones.hasta);
    const hasta = Number.isFinite(hastaRaw) && hastaRaw > desde + 0.4 ? Math.min(durOrig, hastaRaw) : durOrig;
    const zoom = Math.max(1.0, Math.min(3.0, Number(opciones.zoom) || 1.0));
    const panXFrac = Number.isFinite(Number(opciones.panXFrac)) ? Number(opciones.panXFrac) : 0;
    const panYFrac = Number.isFinite(Number(opciones.panYFrac)) ? Number(opciones.panYFrac) : 0;
    const espejo = Boolean(opciones.espejo);
    const formato = opciones.formato === '9:16' || opciones.formato === '16:9' ? opciones.formato : 'original';

    const dims = await medirDimensionesMedia(origen);
    const W = formato === '9:16' ? 1080 : formato === '16:9' ? 1920 : dims.width;
    const H = formato === '9:16' ? 1920 : formato === '16:9' ? 1080 : dims.height;

    const baseFiltros: string[] = [];
    if (formato === '9:16') {
      baseFiltros.push("crop='if(gt(iw/ih,9/16),ih*9/16,iw)':'if(gt(iw/ih,9/16),ih,iw*16/9)'");
      baseFiltros.push(`scale=${W}:${H}:flags=lanczos`);
    } else if (formato === '16:9') {
      baseFiltros.push("crop='if(gt(iw/ih,16/9),ih*16/9,iw)':'if(gt(iw/ih,16/9),ih,iw*9/16)'");
      baseFiltros.push(`scale=${W}:${H}:flags=lanczos`);
    } else {
      baseFiltros.push(`scale=${W}:${H}:flags=lanczos`);
    }

    const cadenaAjustes = construirAjustes(
      {
        crop: opciones.crop ?? null,
        zoom,
        panXFrac,
        panYFrac,
        isMirrored: espejo,
        background: 'blur',
      },
      W,
      H,
    );
    const vfFinal = baseFiltros.join(',') + cadenaAjustes;

    const ahora = opciones.fecha ?? new Date();
    const carpeta = carpetaMomentosPorDia(opciones.userData, ahora);
    const p = (n: number) => String(n).padStart(2, '0');
    const sello = `${ahora.getFullYear()}${p(ahora.getMonth() + 1)}${p(ahora.getDate())}-${p(ahora.getHours())}${p(ahora.getMinutes())}${p(ahora.getSeconds())}`;
    const slug = slugSeguro(opciones.titulo || path.basename(origen, path.extname(origen)));
    const salida = path.join(carpeta, `${sello}-${slug}-editado.mp4`);

    const args: string[] = ['-y', '-v', 'error'];
    if (desde > 0.05) args.push('-ss', desde.toFixed(2));
    args.push('-i', origen);
    if (hasta < durOrig - 0.05) args.push('-t', (hasta - desde).toFixed(2));
    args.push(
      '-vf', vfFinal,
      '-pix_fmt', 'yuv420p',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '18',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-movflags', '+faststart',
      salida,
    );

    const res = await ejecutarProceso('ffmpeg', args);
    if (res.code !== 0 || !fs.existsSync(salida)) {
      return { success: false, error: `FFmpeg falló editando el clip: ${res.stderr.slice(0, 200)}` };
    }

    const durNueva = await medirDuracionMedia(salida);
    const stats = fs.statSync(salida);
    const etiquetas: string[] = [];
    if (formato !== 'original') etiquetas.push(formato);
    if (zoom > 1.01) etiquetas.push(`zoom ${zoom.toFixed(1)}x`);
    if (espejo) etiquetas.push('espejo');
    const sufijo = etiquetas.length > 0 ? ` (${etiquetas.join(', ')})` : ' (editado)';

    // Si el .meta.json original tenía segmentos con tiempos (ej. de Whisper), recortar la transcripción al tramo exacto [desde, hasta]
    let transcripcionFinal = opciones.transcripcion || '';
    let segmentosRecortados: Array<{ start: number; end: number; text: string }> | undefined;
    try {
      const metaOrigPath = `${origen}.meta.json`;
      if (fs.existsSync(metaOrigPath)) {
        const metaOrig = JSON.parse(fs.readFileSync(metaOrigPath, 'utf8'));
        if (Array.isArray(metaOrig?.segmentos) && metaOrig.segmentos.length > 0) {
          const filtrados = metaOrig.segmentos
            .filter((s: any) => Number(s.end) > desde + 0.05 && Number(s.start) < hasta - 0.05)
            .map((s: any) => ({
              start: redondear(Math.max(0, Number(s.start) - desde)),
              end: redondear(Math.min(durNueva, Number(s.end) - desde)),
              text: String(s.text || '').trim(),
            }))
            .filter((s: any) => s.text && s.end > s.start);
          if (filtrados.length > 0) {
            segmentosRecortados = filtrados;
            transcripcionFinal = filtrados.map((s: any) => s.text).join(' ');
          }
        }
      }
    } catch { /* conservar transcripción recibida */ }

    const metaData = {
      url: opciones.url || '',
      titulo: `${opciones.titulo || path.basename(origen, path.extname(origen))}${sufijo}`,
      inicio: redondear(desde),
      fin: redondear(hasta),
      duracion: durNueva,
      motivo: opciones.motivo || '',
      transcripcion: transcripcionFinal,
      ...(segmentosRecortados ? { segmentos: segmentosRecortados } : {}),
      verificar: Array.isArray(opciones.verificar) ? opciones.verificar : [],
      creadoEn: ahora.toISOString(),
    };
    try {
      fs.writeFileSync(`${salida}.meta.json`, JSON.stringify(metaData, null, 2), 'utf8');
    } catch { /* metadata opcional */ }

    const item: MomentoDescargado = {
      id: `${diaDe(ahora)}/${path.basename(salida)}`,
      nombre: path.basename(salida),
      ruta: salida,
      dia: diaDe(ahora),
      bytes: stats.size,
      ...metaData,
    };
    return { success: true, item, carpeta };
  } catch (err: any) {
    return { success: false, error: String(err?.message || err || 'Error editando el clip.') };
  }
}

export interface OpcionesImportarVideoCorto {
  url?: string;
  rutaLocal?: string;
  userData: string;
  usarWhisper?: boolean;
  recortarRelleno?: boolean;
  transcribir?: (ruta: string) => Promise<{
    ok: boolean;
    segmentos?: Array<{ start: number; end: number; text: string }>;
    texto?: string;
    error?: string;
  }>;
  avisar?: (msg: string) => void;
  fecha?: Date;
}

/**
 * Descarga un vídeo corto de TikTok / Instagram / Facebook / YouTube (o importa un MP4 local),
 * opcionalmente lo transcribe con Whisper (solo si el usuario marcó `usarWhisper`), recorta
 * silencios/relleno en bordes si dura <= 95 s, y lo guarda listo en `descargas/momentos/AAAA-MM-DD/`.
 */
export async function importarVideoCortoConWhisper(
  opciones: OpcionesImportarVideoCorto,
): Promise<ResultadoDescargaMomento> {
  try {
    const ahora = opciones.fecha ?? new Date();
    const carpeta = carpetaMomentosPorDia(opciones.userData, ahora);
    const p = (n: number) => String(n).padStart(2, '0');
    const sello = `${ahora.getFullYear()}${p(ahora.getMonth() + 1)}${p(ahora.getDate())}-${p(ahora.getHours())}${p(ahora.getMinutes())}${p(ahora.getSeconds())}`;

    let rutaMp4 = '';
    let tituloBase = 'Vídeo corto';
    const urlLimpia = String(opciones.url || '').trim();
    const localLimpio = String(opciones.rutaLocal || '').trim();

    if (localLimpio) {
      if (!fs.existsSync(localLimpio)) {
        return { success: false, error: 'El archivo local elegido no existe.' };
      }
      tituloBase = path.basename(localLimpio, path.extname(localLimpio));
      const slug = slugSeguro(tituloBase);
      rutaMp4 = path.join(carpeta, `${sello}-${slug}.mp4`);
      opciones.avisar?.('Copiando vídeo local a la carpeta de momentos…');
      if (path.extname(localLimpio).toLowerCase() === '.mp4') {
        fs.copyFileSync(localLimpio, rutaMp4);
      } else {
        const rConv = await ejecutarProceso('ffmpeg', [
          '-y', '-v', 'error', '-i', localLimpio,
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
          '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', rutaMp4,
        ]);
        if (rConv.code !== 0 || !fs.existsSync(rutaMp4)) {
          return { success: false, error: 'No se pudo convertir el vídeo local a MP4.' };
        }
      }
    } else if (urlLimpia) {
      if (!enlaceValido(urlLimpia)) {
        return { success: false, error: 'El enlace tiene que empezar por https://' };
      }
      const yt = buscarYtDlp(opciones.userData);
      if (!yt) {
        return { success: false, error: 'No se encuentra yt-dlp.exe en las carpetas de CIPHER.' };
      }
      opciones.avisar?.('Descargando vídeo (TikTok / Instagram / Facebook / YouTube)…');
      const plantilla = path.join(carpeta, `${sello}-corto.%(ext)s`);
      const rDl = await ejecutarProceso(yt, [
        '--no-playlist',
        '--no-warnings',
        '--retries', '2',
        '--fragment-retries', '2',
        '--format', 'bv+ba/b',
        '-S', 'res:1080',
        '--merge-output-format', 'mp4',
        '-o', plantilla,
        '--print', 'after_move:__RUTA__%(filepath)s',
        urlLimpia,
      ]);
      const matchRuta = `${rDl.stdout}\n${rDl.stderr}`.match(/__RUTA__(.+)/);
      const rutaImpresa = matchRuta ? matchRuta[1].trim() : '';
      const esperado = path.join(carpeta, `${sello}-corto.mp4`);
      const rutaDescargada = rutaImpresa && fs.existsSync(rutaImpresa)
        ? rutaImpresa
        : (fs.existsSync(esperado) ? esperado : '');
      if (rDl.code !== 0 || !rutaDescargada) {
        const msgLim = explicarErrorDescarga(rDl.stderr || rDl.stdout, redDe(urlLimpia));
        return { success: false, error: `No se pudo descargar el enlace: ${msgLim}` };
      }
      if (!rutaDescargada.toLowerCase().endsWith('.mp4')) {
        const rConv = await ejecutarProceso('ffmpeg', [
          '-y', '-v', 'error', '-i', rutaDescargada,
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
          '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
          esperado,
        ]);
        if (rConv.code !== 0 || !fs.existsSync(esperado)) {
          return { success: false, error: 'Se descargó el vídeo pero falló la conversión a MP4.' };
        }
        rutaMp4 = esperado;
      } else {
        rutaMp4 = rutaDescargada;
      }
      try {
        const u = new URL(urlLimpia);
        tituloBase = `Clip ${u.hostname.replace(/^www\./, '')}`;
      } catch {
        tituloBase = 'Clip descargado';
      }
    } else {
      return { success: false, error: 'Pega un enlace o elige un archivo MP4 local.' };
    }

    let duracion = await medirDuracionMedia(rutaMp4);
    let transcripcion = '';
    let segmentos: Array<{ start: number; end: number; text: string }> = [];

    if (opciones.usarWhisper && opciones.transcribir) {
      opciones.avisar?.('Transcribiendo audio con Whisper…');
      const rW = await opciones.transcribir(rutaMp4);
      if (rW?.ok) {
        segmentos = Array.isArray(rW.segmentos)
          ? rW.segmentos
              .map((s) => ({
                start: redondear(Number(s.start) || 0),
                end: redondear(Number(s.end) || 0),
                text: String(s.text || '').trim(),
              }))
              .filter((s) => s.text && s.end > s.start)
          : [];
        transcripcion = (rW.texto || segmentos.map((s) => s.text).join(' ')).trim();
      } else if (rW?.error) {
        opciones.avisar?.(`Aviso Whisper: ${rW.error.slice(0, 120)}`);
      }
    }

    // Si es vídeo corto (<= 95 s) con transcripción Whisper, recortar silencio/relleno muerto al inicio/final
    if (opciones.recortarRelleno !== false && duracion <= 95 && segmentos.length >= 1) {
      const iniVoz = Math.max(0, segmentos[0].start - 0.25);
      const finVoz = Math.min(duracion, segmentos[segmentos.length - 1].end + 0.35);
      if ((iniVoz > 0.6 || duracion - finVoz > 0.8) && finVoz - iniVoz >= 4.0) {
        opciones.avisar?.(`Recortando relleno inicial/final (${iniVoz.toFixed(1)}s–${finVoz.toFixed(1)}s)…`);
        const tmpRec = rutaMp4.replace(/\.mp4$/i, '-rec.mp4');
        const rRec = await ejecutarProceso('ffmpeg', [
          '-y', '-v', 'error',
          '-ss', iniVoz.toFixed(2),
          '-i', rutaMp4,
          '-t', (finVoz - iniVoz).toFixed(2),
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
          '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
          tmpRec,
        ]);
        if (rRec.code === 0 && fs.existsSync(tmpRec)) {
          fs.renameSync(tmpRec, rutaMp4);
          duracion = await medirDuracionMedia(rutaMp4);
          segmentos = segmentos.map((s) => ({
            start: redondear(Math.max(0, s.start - iniVoz)),
            end: redondear(Math.min(duracion, s.end - iniVoz)),
            text: s.text,
          }));
        }
      }
    }

    const stats = fs.statSync(rutaMp4);
    const metaData = {
      url: urlLimpia,
      titulo: tituloBase,
      inicio: 0,
      fin: duracion,
      duracion,
      motivo: opciones.usarWhisper ? 'Importado con Whisper (vídeo corto / red social)' : 'Importado para edición manual',
      transcripcion,
      ...(segmentos.length > 0 ? { segmentos } : {}),
      verificar: [] as string[],
      creadoEn: ahora.toISOString(),
    };
    try {
      fs.writeFileSync(`${rutaMp4}.meta.json`, JSON.stringify(metaData, null, 2), 'utf8');
    } catch { /* metadata opcional */ }

    const item: MomentoDescargado = {
      id: `${diaDe(ahora)}/${path.basename(rutaMp4)}`,
      nombre: path.basename(rutaMp4),
      ruta: rutaMp4,
      dia: diaDe(ahora),
      bytes: stats.size,
      ...metaData,
    };
    return { success: true, item, carpeta };
  } catch (err: any) {
    return { success: false, error: String(err?.message || err || 'Error importando el vídeo corto.') };
  }
}

export interface PorcentajesRespuesta {
  stock: number;
  ia: number;
  visuals: number;
  motion: number;
  detective?: number;
}

/**
 * Lee porcentajes escritos en español llano para las partes con voz clonada (0% vídeo original).
 * Ej: "50% stock, 30% ia, 20% visuales, detective 70%".
 * Devuelve `null` si el texto no menciona ningún porcentaje reconocible.
 */
export function parsearPorcentajesEscritos(texto: string): PorcentajesRespuesta | null {
  const s = String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!s.trim()) return null;

  const leer = (patrones: string[]): number | undefined => {
    for (const pat of patrones) {
      const r1 = new RegExp(`(\\d{1,3})\\s*%?\\s*(?:de\\s+)?(?:${pat})\\b`, 'i');
      const r2 = new RegExp(`(?:${pat})\\s*(?:al|a|=|:)?\\s*(\\d{1,3})\\s*%?`, 'i');
      const m = s.match(r1) || s.match(r2);
      if (m) return Math.max(0, Math.min(100, Number(m[1])));
    }
    return undefined;
  };

  const stock = leer(['stock', 'pexels']);
  const ia = leer(['ia\\s*fotos?', 'fotos?\\s*ia', 'imagenes?\\s*ia', 'ia']);
  const visuals = leer(['visuales?', 'graficos?']);
  const motion = leer(['motion', 'animacion(?:es)?']);
  const detective = leer(['detective']);

  if (stock === undefined && ia === undefined && visuals === undefined && motion === undefined && detective === undefined) {
    return null;
  }

  const baseStock = stock ?? 0;
  const baseIa = ia ?? 0;
  const baseVis = visuals ?? 0;
  const baseMot = motion ?? 0;
  const suma = baseStock + baseIa + baseVis + baseMot;
  if (suma === 0) {
    return { stock: 40, ia: 30, visuals: 30, motion: 0, ...(detective !== undefined ? { detective } : {}) };
  }
  const nStock = Math.round((baseStock / suma) * 100);
  const nIa = Math.round((baseIa / suma) * 100);
  const nVis = Math.round((baseVis / suma) * 100);
  const nMot = Math.max(0, 100 - nStock - nIa - nVis);
  return {
    stock: nStock,
    ia: nIa,
    visuals: nVis,
    motion: nMot,
    ...(detective !== undefined ? { detective } : {}),
  };
}

