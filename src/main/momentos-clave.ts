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
import Anthropic from '@anthropic-ai/sdk';
import { BuildFailure } from './build/media';
import { enlaceValido } from './descargas';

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
    'Eres un editor editorial que identifica los momentos más potentes y autocontenidos de un vídeo largo de YouTube.',
    'Devuelve ÚNICAMENTE un arreglo JSON válido (sin texto antes ni después, sin comentarios).',
    'Formato exacto de cada elemento:',
    '{"inicio": 120.5, "fin": 195.0, "titulo": "Título corto y claro", "motivo": "Por qué engancha o genera debate", "verificar": ["cifra, nombre, fecha o afirmación sin fuente que pueda venir mal por subtítulo automático"]}',
    `Reglas estrictas: propone hasta ${cantidad} momentos que duren entre ${minSeg} y ${maxSeg} segundos, sin solaparse, usando solo tiempos existentes en los bloques proporcionados.`,
    'En "verificar", lista cualquier cifra, nombre propio, fecha o afirmación sin fuente que convenga comprobar antes de publicar (o [] si no hay ninguna).',
  ].join('\n');

  const lineas = tramo.bloques.map((b) => `[${b.inicio.toFixed(1)}-${b.fin.toFixed(1)}] ${b.texto}`);
  const cabecera = tituloVideo ? `Vídeo: ${tituloVideo}\n` : '';
  const usuario = `${cabecera}Tramo ${tramo.indice + 1} (${tramo.inicio.toFixed(1)}s–${tramo.fin.toFixed(1)}s):\n${lineas.join('\n')}`;
  return { sistema, usuario };
}

/**
 * Pide a Claude los momentos clave de un tramo usando el MISMO transporte que `anthropicDirector`
 * (SDK con `ANTHROPIC_API_KEY`, CLI si `CIPHER_CLAUDE_TRANSPORTE=cli`, o `opciones.cliente` en pruebas).
 */
export async function pedirMomentos(
  tramo: TramoSubtitulos,
  opciones: OpcionesPedirMomentos = {},
): Promise<MomentoCandidato[]> {
  if (!tramo || !Array.isArray(tramo.bloques) || tramo.bloques.length === 0) return [];

  const apiKey = opciones.apiKey ?? process.env.ANTHROPIC_API_KEY;
  const porCli = !opciones.cliente && process.env.CIPHER_CLAUDE_TRANSPORTE === 'cli';
  if (!opciones.cliente && !porCli && !apiKey) {
    throw new BuildFailure('CREDENTIALS', 'Falta ANTHROPIC_API_KEY para buscar momentos clave con Claude.');
  }

  const modelo = opciones.modelo || process.env.CIPHER_CLAUDE_MODELO_DIRECTOR || MODELO_MOMENTOS_POR_DEFECTO;
  const mensajes: ClienteClaudeMensajes = opciones.cliente ?? (porCli
    ? ((await import('./visuals/claude-cli')).clienteClaudeCli() as unknown as ClienteClaudeMensajes)
    : new Anthropic({ apiKey }).messages);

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
