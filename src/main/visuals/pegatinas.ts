/**
 * PEGATINAS: IMÁGENES RECORTADAS ENCIMA DE LOS CLIPS DEL ORIGINAL (fase 5 de docs/ESTILO-VIDEOS-CORTOS.md).
 *
 * Para qué (John, 11-11-2026): «agregarle valor al vídeo, no solo narración», para que un vídeo viral
 * reutilizado no dé problemas de copia. Solo en «✂️ Vídeos cortos», y después del montaje: hace falta saber
 * qué clips son del original y dónde caen.
 *
 * Es el camino que se probó a mano con el vídeo de los inmigrantes (7 de 9 clips con imagen, y a John le
 * gustó animado):
 *   1. UNA llamada a DeepSeek con el guion entero: el tema central, sus elementos y una imagen por clip
 *      (`promptPegatinas`).
 *   2. Por clip: buscar (la web primero, con las claves de Serper que rotan; luego Pixabay, Pexels y
 *      Wikimedia), bajar, recortar con rembg y quedarse con hasta 3 recortes válidos.
 *   3. El verificador con visión (`deepseek-flash` SIN razonar: razonando, un clip se quedaba pensando los
 *      8.000 tokens y no contestaba) mira el fotograma con 6 zonas y las candidatas: si es lo pedido, si está
 *      COMPLETA, si es solo texto, qué zonas están libres.
 *   4. Los clips sin ninguna buena: UNA llamada más pide otra búsqueda sabiendo qué salió mal.
 *   5. Comprobación del SITIO: se monta la pegatina y se pregunta solo si tapa texto, una cara o lo
 *      principal; si tapa, la siguiente zona (hasta 4). Sin razonar, el modelo acierta las imágenes pero se
 *      equivoca más con las zonas en abstracto: juzgar lo ya montado es lo fiable.
 *
 * Lo que sale: `pegatinas/manifiesto.json` en el proyecto, con cada pegatina (archivo, segundo de inicio,
 * duración y caja en el cuadro del formato: 1080 x 1920, 1920 x 1080 o 1080 x 1080). La vista previa y el
 * export leen de ahí.
 *
 * EN CUALQUIER FORMATO (John, 12-11-2026). Antes solo vertical; ahora cada formato tiene su cuadro y sus 6
 * zonas (`zonasPara` en pegatinas-prompt.ts), y el cuadro queda guardado en el manifiesto.
 */
import * as fs from 'fs';
import * as path from 'path';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';
import { createHash } from 'crypto';

import {
  promptPegatinas, leerPlanPegatinas, promptVerificarPegatina, leerVerificacion, elegirPegatina,
  cuadroDeFormato, zonasPara, preferenciaZonas, CUADRO_VERTICAL, tamanoPegatina, SUPERFICIE_PEGATINA, SUPERFICIE_APRETADA, NOTA_MINIMA_PEGATINA,
  type ClipParaPegatina, type PlanPegatinas, type PegatinaElegida, type Cuadro,
} from '../../shared/pegatinas-prompt';
import { buscarWeb, buscarEnFuentes, type CandidatoImagen } from './fuentes-imagen';
import { rutaAyudantePegatinas } from './pegatinas-py';
import { construirAjustes, type AjustesVideo } from '../ajustes-video';

const ejecutar = promisify(execFile);
const DEEPSEEK = 'https://api.deepseek.com/chat/completions';

export interface Caja { x: number; y: number; w: number; h: number }
export interface Pegatina {
  id: string; sceneId: string; archivo: string;
  /** Segundos en la línea de tiempo. */
  inicio: number; duracion: number;
  /** En el cuadro del manifiesto (`cuadro`). */
  caja: Caja; zona: number;
  frase: string; consulta: string; muestra: string;
}
export interface ManifiestoPegatinas {
  version: 1; creado: string; planId: string; tema: string; elementos: string[];
  activo: boolean;
  /** El cuadro en el que están las cajas. Los manifiestos de antes no lo llevan: eran de 1080 x 1920. */
  cuadro?: Cuadro;
  pegatinas: Pegatina[];
  sinImagen: Array<{ sceneId: string; frase: string; motivo: string }>;
  coste: { deepseekTokens: number; flashTokens: number; busquedasWeb: number; segundos: number };
}

export const carpetaPegatinas = (proyecto: string) => path.join(proyecto, 'pegatinas');
const rutaManifiesto = (proyecto: string) => path.join(carpetaPegatinas(proyecto), 'manifiesto.json');

export async function leerPegatinas(proyecto: string): Promise<ManifiestoPegatinas | null> {
  try { return JSON.parse(await fs.promises.readFile(rutaManifiesto(proyecto), 'utf8')); } catch { return null; }
}
export async function activarPegatinas(proyecto: string, activo: boolean): Promise<ManifiestoPegatinas | null> {
  const m = await leerPegatinas(proyecto);
  if (!m) return null;
  m.activo = activo;
  await escribirAtomico(rutaManifiesto(proyecto), JSON.stringify(m, null, 1));
  return m;
}
async function escribirAtomico(ruta: string, texto: string) {
  await fs.promises.mkdir(path.dirname(ruta), { recursive: true });
  await fs.promises.writeFile(ruta + '.tmp', texto, 'utf8');
  await fs.promises.rename(ruta + '.tmp', ruta);
}

async function python(orden: string, entrada: unknown, carpeta: string): Promise<any> {
  const ayudante = rutaAyudantePegatinas();
  const tag = createHash('sha1').update(orden + JSON.stringify(entrada)).digest('hex').slice(0, 10);
  const fin = path.join(carpeta, `py-${orden}-${tag}-in.json`), fout = path.join(carpeta, `py-${orden}-${tag}-out.json`);
  await fs.promises.writeFile(fin, JSON.stringify(entrada), 'utf8');
  try {
    // `-I`: las candidatas vienen de la web; que Python no cargue nada de la carpeta donde están.
    await ejecutar('python', ['-I', ayudante, orden, fin, fout], { maxBuffer: 1 << 24, timeout: 10 * 60_000 });
    return JSON.parse(await fs.promises.readFile(fout, 'utf8'));
  } finally {
    await fs.promises.rm(fin, { force: true }).catch(() => {}); await fs.promises.rm(fout, { force: true }).catch(() => {});
  }
}

/** Hasta N tareas a la vez, en orden de entrada. */
async function enParalelo<T, R>(cosas: readonly T[], n: number, f: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(cosas.length); let sig = 0;
  await Promise.all(Array.from({ length: Math.min(n, cosas.length) }, async () => {
    while (sig < cosas.length) { const i = sig++; out[i] = await f(cosas[i], i); }
  }));
  return out;
}

const urlDeDatos = (f: string) => 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64');

interface ClipDeOriginal { sceneId: string; i: number; texto: string; inicio: number; duracion: number; archivo: string; desdeEnArchivo: number }

/**
 * UNA PEGATINA POR CLIP DEL ORIGINAL, NO POR FRASE (11-11-2026). Antes se agrupaba por escena, y la voz de ElevenLabs
 * sale en pocas frases largas: el vídeo de 11 clips del original tuvo 2 escenas y las imágenes no tuvieron dónde ir.
 * Ahora cada clip del montaje es una unidad, con su propio tiempo. Su texto son las palabras de la voz que suenan
 * DURANTE ese clip: el tiempo de cada palabra se reparte dentro de su frase, a partes iguales (Whisper no da
 * tiempos por palabra en la voz generada).
 */
function palabrasDeLaVoz(segs: any[]): Array<{ w: string; t: number }> {
  const out: Array<{ w: string; t: number }> = [];
  for (const s of segs) {
    const ini = Number(s?.start ?? s?.startSeconds) || 0;
    const fin = Number(s?.end ?? (ini + (Number(s?.durationSeconds) || 0))) || ini;
    const ws = String(s?.text || '').trim().split(/\s+/).filter(Boolean);
    if (!ws.length) continue;
    const paso = (fin - ini) / ws.length;
    ws.forEach((w, k) => out.push({ w, t: ini + (k + 0.5) * paso }));
  }
  return out;
}

function clipsDelOriginal(state: any): { planId: string; clips: ClipDeOriginal[] } {
  const enTimeline = (state.timelineVideoClips || []).filter((c: any) => c.localMixPlanId && c.type !== 'audio');
  const planId = String(enTimeline[0]?.localMixPlanId || '');
  const segs: any[] = state.localMixScenes?.length ? state.localMixScenes : state.newAudioSegments?.length ? state.newAudioSegments : [];
  const palabras = palabrasDeLaVoz(segs);
  const originales = enTimeline.filter((c: any) => c.category === 'original' && c.path)
    .sort((a: any, b: any) => a.startSeconds - b.startSeconds);
  const clips: ClipDeOriginal[] = [];
  originales.forEach((c: any, i: number) => {
    const inicio = Number(c.startSeconds) || 0;
    const duracion = Number(c.durationSeconds) || 0;
    const texto = palabras.filter(p => p.t >= inicio && p.t < inicio + duracion).map(p => p.w).join(' ').trim();
    clips.push({ sceneId: String(c.id), i, texto, inicio, duracion, archivo: String(c.path), desdeEnArchivo: 0 });
  });
  return { planId, clips: clips.filter(c => c.duracion >= 0.5 && c.texto) };
}

async function deepseekJSON(clave: string, contenido: string, maxTokens: number): Promise<{ json: any; tokens: number }> {
  const r = await fetch(DEEPSEEK, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + clave },
    body: JSON.stringify({ model: 'deepseek-v4-pro', temperature: 0.2, max_tokens: maxTokens, stream: false, thinking: { type: 'disabled' },
      response_format: { type: 'json_object' }, messages: [{ role: 'user', content: contenido }] }), signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error('DeepSeek ' + r.status);
  const d: any = await r.json();
  return { json: JSON.parse(String(d?.choices?.[0]?.message?.content || '{}')), tokens: Number(d?.usage?.total_tokens) || 0 };
}

/** Visión sin razonar: una pregunta, varias imágenes, la respuesta en texto. Hasta 3 intentos. */
async function flash(clave: string, texto: string, imagenes: string[]): Promise<{ texto: string; tokens: number }> {
  let tokens = 0;
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(DEEPSEEK, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + clave },
        body: JSON.stringify({ model: 'deepseek-flash', max_tokens: 3000, thinking: { type: 'disabled' },
          messages: [{ role: 'user', content: [{ type: 'text', text: texto }, ...imagenes.map(f => ({ type: 'image_url', image_url: { url: urlDeDatos(f) } }))] }] }),
        signal: AbortSignal.timeout(90_000) });
      if (!r.ok) continue;
      const d: any = await r.json();
      tokens += Number(d?.usage?.total_tokens) || 0;
      const t = String(d?.choices?.[0]?.message?.content || '');
      if (t.trim()) return { texto: t, tokens };
    } catch { /* siguiente intento */ }
  }
  return { texto: '', tokens };
}

/** Candidatas de una consulta: la web (pidiendo «png») primero, luego los bancos gratis. Bajadas a `dir`. */
async function bajarCandidatas(consulta: string, dir: string, contar: { web: number }, max = 6): Promise<string[]> {
  await fs.promises.mkdir(dir, { recursive: true });
  const web = await buscarWeb(consulta + ' png', { limite: 6 }).catch(() => [] as CandidatoImagen[]); contar.web++;
  const libres = await buscarEnFuentes(consulta, ['pixabay', 'pexels', 'wikimedia'], { limite: 3 }).catch(() => [] as CandidatoImagen[]);
  const orden = ['pixabay', 'pexels', 'wikimedia'];
  const cands = [...web.slice(0, 4), ...libres.sort((a, b) => orden.indexOf(a.fuente) - orden.indexOf(b.fuente) || a.posicion - b.posicion).slice(0, 4)];
  const files: string[] = [];
  for (const c of cands) {
    if (files.length >= max) break;
    for (const u of [c.url, c.miniatura, ...(c.alternativas || [])]) {
      try {
        const r = await fetch(u, { headers: { 'User-Agent': 'CipherStudio/1.0' }, signal: AbortSignal.timeout(15_000) });
        if (!r.ok) continue;
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length < 5000 || buf.length > 15e6) continue;
        const f = path.join(dir, `cand-${createHash('sha1').update(u).digest('hex').slice(0, 10)}.img`);
        await fs.promises.writeFile(f, buf); files.push(f); break;
      } catch { /* la siguiente dirección */ }
    }
  }
  return files;
}

export async function prepararPegatinas(o: { projectPath: string; avisar?: (m: string) => void }): Promise<{ ok: boolean; motivo: string; manifiesto?: ManifiestoPegatinas }> {
  const avisar = o.avisar ?? (() => {});
  const t0 = Date.now();
  const clave = process.env.DEEPSEEK_API_KEY;
  if (!clave) return { ok: false, motivo: 'Falta DEEPSEEK_API_KEY en el .env.' };
  const state = JSON.parse(await fs.promises.readFile(path.join(o.projectPath, 'project-state.json'), 'utf8'));
  const cuadro = cuadroDeFormato(state.aspectRatio);
  const ZONAS = zonasPara(cuadro), PREFERENCIA_ZONAS = preferenciaZonas(cuadro);
  const { planId, clips } = clipsDelOriginal(state);
  if (!clips.length) return { ok: false, motivo: 'El montaje no tiene clips del vídeo original.' };
  const guion = String(state.aiScript || '').trim() || clips.map(c => c.texto).join(' ');
  const base = carpetaPegatinas(o.projectPath);
  const trabajo = path.join(base, 'trabajo');
  await fs.promises.rm(trabajo, { recursive: true, force: true });
  await fs.promises.mkdir(trabajo, { recursive: true });
  const coste = { deepseekTokens: 0, flashTokens: 0, busquedasWeb: 0, segundos: 0 };
  const contar = { web: 0 };

  // 1 · El tema y una imagen por clip.
  avisar(`Pegatinas: eligiendo qué imagen va en cada uno de los ${clips.length} clips de tu vídeo…`);
  const pedidos: ClipParaPegatina[] = clips.map(c => ({ i: c.i, texto: c.texto }));
  const p1 = await deepseekJSON(clave, promptPegatinas(guion, pedidos), 3500);
  coste.deepseekTokens += p1.tokens;
  const plan: PlanPegatinas = leerPlanPegatinas(p1.json, pedidos);
  avisar(`Pegatinas: tema «${plan.tema.slice(0, 90)}»`);

  // 2 · El fotograma del medio de cada clip.
  const dirDe = (c: ClipDeOriginal) => path.join(trabajo, 'clip-' + String(c.i).padStart(3, '0'));
  // CON EL ENCUADRE DE JOHN PUESTO (recorte, zoom, espejo y relleno difuminado), que es como se va a ver.
  // MEDIDO el 11-11-2026 con su vídeo del tabaco (recorte del 21 % arriba y zoom 1,35): las imágenes se
  // habían colocado mirando el vídeo SIN encuadrar y en el export quedaban fuera de sitio. El filtro es el
  // mismo del export (`ajustes-video.ts`); el fondo se fuerza a difuminado, que es lo que manda la pantalla.
  const ajustes = state.ajustesVideo && typeof state.ajustesVideo === 'object'
    ? construirAjustes({ ...(state.ajustesVideo as AjustesVideo), background: 'blur' }, cuadro.w, cuadro.h) : '';
  // El MISMO recorte central que el export (index.ts, `baseVF`): sin él, un original de otra forma salía
  // estirado en el fotograma que se mira, y las imágenes se colocaban sobre un vídeo que no es el que se ve.
  const relacion = cuadro.w === cuadro.h ? ['ih', 'iw'] : cuadro.w > cuadro.h ? ['ih*16/9', 'iw*9/16'] : ['ih*9/16', 'iw*16/9'];
  const encuadreBase = `crop=w='min(iw,${relacion[0]})':h='min(ih,${relacion[1]})':x='(iw-ow)/2':y='(ih-oh)/2',scale=${cuadro.w}:${cuadro.h}`;
  if (ajustes) avisar('Pegatinas: se mira tu vídeo ya encuadrado (con tu recorte y tu zoom)');
  await enParalelo(clips, 4, async c => {
    await fs.promises.mkdir(dirDe(c), { recursive: true });
    await ejecutar('ffmpeg', ['-y', '-v', 'error', '-ss', String(Math.max(0, c.desdeEnArchivo + Math.min(c.duracion / 2, 1.5))), '-i', c.archivo,
      '-frames:v', '1', '-vf', encuadreBase + ajustes, path.join(dirDe(c), 'fotograma.png')]).catch(() => {});
  });

  // 2b · LA FRANJA DEL TEXTO QUEMADO, una vez por vídeo. MEDIDO el 11-11-2026 en el vídeo de las drogas: con
  // la comprobación por fotograma, 5 de 15 pegatinas tapaban texto en el vídeo exportado, porque ese texto
  // sale palabra a palabra y en el fotograma comprobado el hueco estaba vacío. Se pregunta con una regla del
  // 0 al 100 al lado de 9 fotogramas, y las zonas que tocan la franja se recortan o se descartan ANTES de
  // probar ningún sitio. Si no responde, se sigue como antes (solo la comprobación por fotograma).
  let banda: { desde: number; hasta: number } | null = null;
  try {
    const conFoto = clips.filter(c => fs.existsSync(path.join(dirDe(c), 'fotograma.png')));
    const muestra = conFoto.filter((_, k) => k % Math.max(1, Math.floor(conFoto.length / 9)) === 0).slice(0, 9);
    if (muestra.length) {
      const hoja = path.join(trabajo, 'hoja-regla.jpg');
      await python('hoja_regla', { cuadro, fotogramas: muestra.map(c => path.join(dirDe(c), 'fotograma.png')), salida: hoja }, trabajo);
      // SOLO LOS SUBTÍTULOS, NO TODO EL TEXTO. MEDIDO el 11-11-2026 en el vídeo del tabaco (`…1615`): preguntando por
      // «texto sobreimpreso» contó también los rótulos del dibujo («nicotina», «2056», «70 causan cáncer») y dio
      // del 10 al 67 %: no quedó ninguna zona y salieron 0 de 11 imágenes. Los subtítulos estaban del 15 al 25 %.
      // Los rótulos sueltos del dibujo los cubre la comprobación del sitio, fotograma a fotograma.
      const r = await flash(clave, 'Son ' + muestra.length + ' fotogramas del MISMO vídeo, cada uno con una regla roja del 0 (arriba) al 100 (abajo) a su izquierda. ' +
        '¿El vídeo lleva SUBTÍTULOS: una frase escrita que va cambiando y que sale SIEMPRE A LA MISMA ALTURA en todos los fotogramas? ' +
        'Si los lleva, di entre qué marcas de la regla está ESA franja (suele ocupar entre 5 y 15 marcas). ' +
        'NO cuentes los rótulos, cifras o etiquetas que forman parte del dibujo y salen en sitios distintos en cada fotograma, ni los números de la regla. ' +
        'Responde SOLO con JSON: {"hay_subtitulos": true, "desde": 15, "hasta": 25}', [hoja]);
      coste.flashTokens += r.tokens;
      const m = /\{[\s\S]*\}/.exec(r.texto);
      const j = m ? JSON.parse(m[0]) : null;
      const vale = j && j.hay_subtitulos === true && Number.isFinite(+j.desde) && Number.isFinite(+j.hasta) && +j.hasta > +j.desde;
      // Una franja de más de 25 marcas no son subtítulos: es que volvió a juntar todo el texto. No se usa.
      if (vale && +j.hasta - +j.desde <= 25)
        banda = { desde: Math.max(0, +j.desde - 3) / 100 * cuadro.h, hasta: Math.min(100, +j.hasta + 3) / 100 * cuadro.h };
      avisar(banda ? `Pegatinas: los subtítulos del vídeo van entre el ${j.desde} % y el ${j.hasta} % del alto; ahí no va ninguna imagen`
        : vale ? `Pegatinas: la franja medida (${j.desde}-${j.hasta} %) es demasiado alta para ser subtítulos; se comprueba clip a clip`
          : 'Pegatinas: el vídeo no lleva subtítulos encima (o no se pudo medir)');
    }
  } catch (e: any) { avisar('Pegatinas: no se pudo medir dónde está el texto (' + e.message + ')'); }
  /** La zona sin la franja del texto: se queda con el trozo más alto que quede libre, o `null` si no queda sitio. */
  const zonaSinTexto = (zid: number) => {
    const z = ZONAS.find(x => x.id === zid)!;
    if (!banda || banda.hasta <= z.y || banda.desde >= z.y + z.h) return z;
    const arriba = Math.max(0, banda.desde - z.y), abajo = Math.max(0, z.y + z.h - banda.hasta);
    const h = Math.max(arriba, abajo);
    // Lo mínimo que tiene que quedar: 220 px en vertical (el 11,5 % del alto) y, además, casi la mitad de la zona.
    // MEDIDO el 12-11-2026 en horizontal (vídeo v2): la franja recortó la fila de abajo a ~160 px y salieron
    // imágenes de 150 px que casi no se veían. Con un trozo así, mejor otra zona.
    if (h < Math.max(Math.round(cuadro.h * 0.115), Math.round(z.h * 0.45))) return null;
    return { ...z, y: abajo >= arriba ? banda.hasta : z.y, h };
  };

  type Veredicto = NonNullable<ReturnType<typeof leerVerificacion>>;
  const resultado = new Map<string, { veredicto: Veredicto | null; buenas: string[]; elegida: { id: string; zona: number; apretada: boolean } | null; pedido: PegatinaElegida | undefined; motivo: string }>();

  // 3 · Buscar, recortar y verificar un clip con una consulta.
  const intentar = async (c: ClipDeOriginal, pedido: PegatinaElegida | undefined, ronda: number) => {
    const dir = path.join(dirDe(c), 'ronda-' + ronda);
    if (!pedido || pedido.tipo !== 'foto' || !pedido.consulta) { resultado.set(c.sceneId, { veredicto: null, buenas: [], elegida: null, pedido, motivo: 'sin foto pedida' }); return; }
    if (!fs.existsSync(path.join(dirDe(c), 'fotograma.png'))) { resultado.set(c.sceneId, { veredicto: null, buenas: [], elegida: null, pedido, motivo: 'no se pudo sacar el fotograma' }); return; }
    const files = await bajarCandidatas(pedido.consulta, dir, contar);
    const rec = files.length ? (await python('recortar', { clips: [{ i: c.i, dir, files }], max: 3 }, trabajo))[0] : { buenas: [] };
    const buenas: string[] = (rec.buenas || []).map((b: any) => b.file);
    if (!buenas.length) { resultado.set(c.sceneId, { veredicto: null, buenas, elegida: null, pedido, motivo: files.length ? 'ningún recorte limpio' : 'la búsqueda no trajo nada' }); return; }
    await python('preparar', { cuadro, zonas: ZONAS, clips: [{ dir, fotograma: path.join(dirDe(c), 'fotograma.png'), buenas }] }, trabajo);
    const ids = buenas.map((_, k) => 'ABC'[k]);
    const r = await flash(clave, promptVerificarPegatina({ texto: c.texto, tema: plan.tema, imagen: pedido.imagen, candidatas: ids }),
      [path.join(dir, 'verif-fotograma.jpg'), ...ids.map(id => path.join(dir, `verif-${id}.jpg`))]);
    coste.flashTokens += r.tokens;
    const v = leerVerificacion(r.texto, ids, ZONAS);
    const elegida = v ? elegirPegatina(v, PREFERENCIA_ZONAS) : null;
    resultado.set(c.sceneId, { veredicto: v, buenas, elegida, pedido,
      motivo: !v ? 'el verificador no respondió' : elegida ? '' : v.candidatas.some(x => x.es_lo_pedido && x.completa && !x.solo_texto && x.nota >= NOTA_MINIMA_PEGATINA) ? 'no hay sitio libre' : 'ninguna imagen valía' });
  };
  avisar('Pegatinas: buscando, recortando y verificando las imágenes…');
  await enParalelo(clips, 3, c => intentar(c, plan.clips.find(x => x.i === c.i), 1));

  // 4 · Segunda búsqueda para los que no tienen NINGUNA imagen buena (no para los que solo no tienen sitio).
  const sinBuena = clips.filter(c => { const r = resultado.get(c.sceneId); return r && !r.elegida && r.motivo !== 'no hay sitio libre' && r.motivo !== 'sin foto pedida'; });
  if (sinBuena.length) {
    avisar(`Pegatinas: segunda búsqueda para ${sinBuena.length} clip(s)…`);
    const pedido = sinBuena.map(c => { const r = resultado.get(c.sceneId)!;
      return `${c.i}: frase «${c.texto}» · se buscó «${r.pedido?.consulta || ''}» · salió: ${(r.veredicto?.candidatas || []).map(x => x.muestra).join('; ') || r.motivo}`; }).join('\n');
    const prompt = [`Tema del vídeo: ${plan.tema}`, `Elementos del tema: ${plan.elementos.map(e => e.nombre + ' (' + e.consulta + ')').join(', ')}`, '',
      'Para estos clips la primera búsqueda de imagen no dio ninguna buena. Propón para cada uno UNA búsqueda nueva, distinta de la primera, EN INGLÉS, de 2 a 6 palabras.',
      'Con UN SUJETO que salga ENTERO al recortarlo: una persona con su cara, o un objeto completo. Del tema y de lo que dice la frase; puede ser otro elemento del tema más relacionado con la frase.',
      'Nada de ropa sin persona, partes del cuerpo sueltas, firmas, texto, mapas ni escenas amplias.', '', pedido, '',
      'Responde SOLO con JSON: {"clips": [{"i": 0, "consulta": "…", "imagen": "qué se verá, en español"}]}'].join('\n');
    try {
      const p2 = await deepseekJSON(clave, prompt, 1500);
      coste.deepseekTokens += p2.tokens;
      const lista: any[] = Array.isArray(p2.json) ? p2.json : p2.json.clips || Object.values(p2.json).find(Array.isArray) || [];
      // MEDIDO: con un solo clip, DeepSeek renumera («i»: 0). Si los índices no son los pedidos, por orden.
      const pedidos2 = sinBuena.map(c => c.i);
      const sonLos = lista.every(x => pedidos2.includes(Number(x.i)));
      await enParalelo(lista.slice(0, sinBuena.length), 3, async (x, k) => {
        const c = sinBuena.find(s => s.i === (sonLos ? Number(x.i) : pedidos2[k]));
        if (!c || !String(x.consulta || '').trim()) return;
        const anterior = resultado.get(c.sceneId)!;
        await intentar(c, { ...(anterior.pedido as PegatinaElegida), consulta: String(x.consulta).slice(0, 80), imagen: String(x.imagen || anterior.pedido?.imagen || '') }, 2);
      });
    } catch (e: any) { avisar('Pegatinas: la segunda búsqueda falló (' + e.message + ')'); }
  }

  // 5 · El sitio, comprobado con la pegatina ya puesta.
  avisar('Pegatinas: comprobando que ninguna tape el texto ni lo principal…');
  // DOS VUELTAS (John, 11-11-2026: «hace falta que esté entre el 90 y el 100 % de los clips de original, para
  // que no me marquen por copia»). Con una sola vuelta estricta, en su vídeo de las drogas 6 de 15 clips se
  // quedaban sin imagen por el sitio, no por la imagen. La 1.ª: tamaño normal, sin tapar texto, caras ni lo
  // principal, en las 6 zonas. La 2.ª, si no cupo: a la mitad de superficie y SOLO sin tapar texto ni caras
  // (tapar un trozo del dibujo se consiente). El texto y las caras no se tapan nunca.
  const preguntaSitio = (estricta: boolean) => 'La primera imagen es un fotograma de vídeo con una imagen recortada puesta ENCIMA (la segunda imagen es esa misma imagen recortada, sola, para que sepas cuál es). ' +
    (estricta
      ? '¿La imagen puesta encima TAPA, aunque sea en parte, algún TEXTO o rótulo del fotograma, alguna CARA, o la figura o el dibujo PRINCIPAL del fotograma (no la imagen puesta)? Que solo tape fondo, cielo o bordes no cuenta. '
      : '¿La imagen puesta encima TAPA, aunque sea en parte, algún TEXTO, letra o rótulo del fotograma, o alguna CARA de persona o personaje? Tapar fondo, bordes, ropa o parte de un objeto o dibujo NO cuenta: solo texto y caras. ') +
    'Responde SOLO con JSON: {"tapa": true, "que": "lo que tapa, en pocas palabras"}';
  const SUPERFICIE_SEGUNDA = 0.045;
  await fs.promises.mkdir(base, { recursive: true });
  const pegatinas: Pegatina[] = [];
  const sinImagen: ManifiestoPegatinas['sinImagen'] = [];
  await enParalelo(clips, 4, async c => {
    const r = resultado.get(c.sceneId);
    if (!r || !r.elegida) { sinImagen.push({ sceneId: c.sceneId, frase: c.texto, motivo: r?.motivo || 'sin resultado' }); return; }
    const archivo = r.buenas['ABC'.indexOf(r.elegida.id)];
    const [[w, h]] = await python('medidas', { files: [archivo] }, trabajo);
    const v = r.veredicto!;
    const zonas = [r.elegida.zona, ...PREFERENCIA_ZONAS.filter(z => z !== r.elegida!.zona)];
    const intentos = [...zonas.map(zid => ({ zid, estricta: true })), ...zonas.map(zid => ({ zid, estricta: false }))];
    for (const { zid, estricta } of intentos) {
      const z = zonaSinTexto(zid);
      if (!z) continue; // la franja del texto se come la zona entera
      const libre = v.zonasLibres.includes(zid);
      const t = tamanoPegatina(w, h, z, cuadro, !estricta ? SUPERFICIE_SEGUNDA : libre ? SUPERFICIE_PEGATINA : SUPERFICIE_APRETADA);
      const caja: Caja = { x: Math.round(z.x + (z.w - t.w) / 2), y: Math.round(z.y + (z.h - t.h) / 2), w: t.w, h: t.h };
      const comp = path.join(dirDe(c), `sitio-z${zid}-${estricta ? 1 : 2}.jpg`), sola = path.join(dirDe(c), 'sola.jpg');
      await python('componer', { cuadro, fotograma: path.join(dirDe(c), 'fotograma.png'), pegatina: archivo, caja, salida: comp, sola }, trabajo);
      const resp = await flash(clave, preguntaSitio(estricta), [comp, sola]);
      coste.flashTokens += resp.tokens;
      let tapa: boolean | null = null;
      try { const m = /\{[\s\S]*\}/.exec(resp.texto); tapa = m ? JSON.parse(m[0]).tapa === true : null; } catch { tapa = null; }
      if (tapa === false) {
        // La imagen elegida se copia fuera de la carpeta de trabajo: es lo que queda en el proyecto.
        const id = 'peg-' + c.sceneId;
        const final = path.join(base, id + '.png');
        await fs.promises.copyFile(archivo, final);
        pegatinas.push({ id, sceneId: c.sceneId, archivo: final, inicio: c.inicio, duracion: c.duracion, caja, zona: zid,
          frase: c.texto, consulta: r.pedido?.consulta || '', muestra: v.candidatas.find(x => x.id === r.elegida!.id)?.muestra || '' });
        return;
      }
    }
    sinImagen.push({ sceneId: c.sceneId, frase: c.texto, motivo: 'tapa texto o una cara en las 6 zonas, también en pequeño' });
  });

  coste.busquedasWeb = contar.web;
  coste.segundos = Math.round((Date.now() - t0) / 100) / 10;
  pegatinas.sort((a, b) => a.inicio - b.inicio);
  const manifiesto: ManifiestoPegatinas = { version: 1, creado: new Date().toISOString(), planId, tema: plan.tema,
    elementos: plan.elementos.map(e => e.nombre), activo: true, cuadro, pegatinas, sinImagen, coste };
  await escribirAtomico(rutaManifiesto(o.projectPath), JSON.stringify(manifiesto, null, 1));
  // La carpeta de trabajo (candidatas, recortes descartados) pesa: se borra. Lo que vale ya está copiado.
  await fs.promises.rm(trabajo, { recursive: true, force: true }).catch(() => {});
  return { ok: true, motivo: `${pegatinas.length} de ${clips.length} clips con imagen`, manifiesto };
}

/**
 * EL EXPORT: una pasada más sobre el MP4 ya montado (después de las capas, antes de la música y los
 * subtítulos). Cada pegatina entra como su secuencia de PNG animada, en su segundo y su sitio. El audio se
 * copia tal cual. Si algo falla, el vídeo ya está entero y sale sin pegatinas.
 */
export async function pegarPegatinas(o: { entrada: string; projectPath: string; avisar?: (m: string) => void }): Promise<{ ok: boolean; motivo: string; segundos?: number }> {
  const avisar = o.avisar ?? (() => {});
  const m = await leerPegatinas(o.projectPath);
  if (!m || !m.activo) return { ok: false, motivo: 'Sin pegatinas.' };
  const vivas = m.pegatinas.filter(p => fs.existsSync(p.archivo) && p.duracion > 0.2);
  if (!vivas.length) return { ok: false, motivo: 'Sin pegatinas válidas.' };
  const comienzo = Date.now();
  const tmp = path.join(carpetaPegatinas(o.projectPath), 'export-' + Date.now());
  await fs.promises.mkdir(tmp, { recursive: true });
  try {
    const anim: Array<{ id: string; dir: string; x: number; y: number }> = await python('animar',
      { fps: 30, pegatinas: vivas.map(p => ({ id: p.id, archivo: p.archivo, caja: p.caja, duracion: p.duracion, dir: path.join(tmp, p.id) })) }, tmp);
    // El vídeo puede no ser de 1080p (calidad de export más baja): las cajas se escalan.
    const { stdout } = await ejecutar('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', o.entrada]);
    const [W, H] = String(stdout).trim().split(',').map(Number);
    const cuadro = m.cuadro || CUADRO_VERTICAL;
    // Si se cambió el formato DESPUÉS de poner las imágenes, sus sitios ya no valen: no se pegan (se avisa).
    if (W > 0 && H > 0 && Math.abs(W / H - cuadro.w / cuadro.h) > 0.02)
      return { ok: false, motivo: `Las imágenes se pusieron para un vídeo de ${cuadro.w}x${cuadro.h} y este es de ${W}x${H}: vuelve a ponerlas (↻ Imágenes).` };
    const k = W > 0 ? W / cuadro.w : 1;
    const args = ['-y', '-v', 'error', '-i', o.entrada];
    for (const a of anim) args.push('-framerate', '30', '-i', path.join(a.dir, '%04d.png'));
    const filtros: string[] = []; let ultimo = '0:v';
    anim.forEach((a, n) => {
      const p = vivas.find(x => x.id === a.id)!;
      filtros.push(`[${n + 1}:v]${k !== 1 ? `scale=iw*${k.toFixed(4)}:-1,` : ''}setpts=PTS-STARTPTS+${p.inicio.toFixed(4)}/TB[p${n}]`);
      filtros.push(`[${ultimo}][p${n}]overlay=${Math.round(a.x * k)}:${Math.round(a.y * k)}:eof_action=pass[v${n}]`);
      ultimo = 'v' + n;
    });
    const salida = o.entrada.replace(/(\.[^.]+)$/, '.pegatinas$1');
    args.push('-filter_complex', filtros.join(';'), '-map', `[${ultimo}]`, '-map', '0:a?', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium',
      '-pix_fmt', 'yuv420p', '-c:a', 'copy', salida);
    await new Promise<void>((resolve, reject) => {
      const ff = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = ''; ff.stderr.on('data', d => { err += String(d); if (err.length > 8000) err = err.slice(-4000); });
      ff.once('error', reject);
      ff.once('close', c => (c === 0 ? resolve() : reject(new Error('ffmpeg ' + c + ' ' + err.slice(-400)))));
    });
    await fs.promises.rename(salida, o.entrada);
    avisar(`[PEGATINAS] ${vivas.length} pegadas${H && H !== cuadro.h ? ` (vídeo de ${W}x${H})` : ''}`);
    return { ok: true, motivo: `${vivas.length} pegatinas`, segundos: (Date.now() - comienzo) / 1000 };
  } finally {
    await fs.promises.rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}
