/**
 * VIDEOS ENCIMA: LAS CAPAS (John, 09-11-2026), como en CapCut.
 *
 * Al soltar un video por encima de las pistas se crea una pista nueva arriba («Video v2», «v3»...)
 * y el video queda ENCIMA: se ve el de arriba mientras dura y despues vuelve el de abajo. El de
 * abajo (el montaje) NUNCA se toca. Van sin sonido: la voz sigue sonando.
 *
 * Se guardan APARTE de `timelineVideoClips` a proposito: la pista de abajo la validan el montaje,
 * las transiciones y el export, que comparan clip a clip con el plan. Meter aqui clips que se
 * solapan con los de abajo habria obligado a tocar todos esos filtros, y olvidar uno rompe el
 * export. Con una lista propia, lo de abajo sigue exactamente igual.
 *
 * Tiempos en segundos del video final. `desde` es el segundo del ARCHIVO donde empieza la capa.
 * `cubre` (opcional) son los segundos de archivo que se ven: si es menor que `duracion`, la capa va
 * mas lenta (el encaje automatico la ralentiza hasta un 20 % para llenar el hueco de un clip).
 */
export type Capa = {
  id: string;
  ruta: string;
  nombre: string;
  /** 2 = la primera pista encima del montaje; cuanto mas alta, mas arriba se ve. */
  pista: number;
  inicio: number;
  duracion: number;
  desde: number;
  /** Lo que dura el archivo entero: el tope para alargarla o moverle el principio. */
  duracionArchivo: number;
  cubre?: number;
  thumbnailUrl?: string;
  /**
   * ZOOM Y ENCUADRE PROPIOS (09-11-2026, John: «no sirve zoom en los clips nuevos»). `zoom` de 1 a
   * 4; `panX`/`panY` en fracciones del cuadro (0,1 = un 10 % del ancho a la derecha). Misma cuenta
   * que el zoom del original en el export: translate + scale desde el centro.
   */
  zoom?: number;
  panX?: number;
  panY?: number;
  /** Volteada en horizontal (botón «Espejo» con la capa seleccionada, 09-11-2026). */
  espejo?: boolean;
  /**
   * TRANSICIONES MANUALES (09-11-2026): el nombre interno de la transición (los mismos 38 de los
   * clips de abajo) al ENTRAR la capa y al SALIR. Se aplican al exportar con el mismo sistema que
   * el montaje: 15 fotogramas que se comen 7 del trozo de antes y 8 del de después, así que la
   * duración total no cambia y la voz no se mueve.
   */
  transicionEntrada?: string;
  transicionSalida?: string;
  /**
   * DE DONDE SALIO (20-11-2026). 'stock-detective' = un plano del Detective puesto por el boton 🕵️ encima de un clip de
   * stock (`shared/stock-detective.ts`): se quitan y se rehacen juntas, sin tocar las que puso John a mano.
   */
  origen?: string;
  /** Encima de esta capa NO van subtitulos: ya lleva su propio titulo (los planos del Detective). */
  sinSubtitulos?: boolean;
};

/**
 * La transición en el corte entre dos tramos seguidos del vídeo final (null = corte seco). Al
 * entrar una capa manda su entrada; al salir, su salida; entre dos capas pegadas, la entrada de la
 * segunda y si no tiene, la salida de la primera.
 */
export function transicionEntreTramos(antes: Capa | null, despues: Capa | null): string | null {
  if (antes && despues && antes.id === despues.id) return null;
  return (despues?.transicionEntrada || antes?.transicionSalida || null);
}

/** El zoom y el encuadre de una capa, saneados: el encuadre nunca deja ver fuera de la imagen. */
export function encuadreDeCapa(c: Pick<Capa, 'zoom' | 'panX' | 'panY'>): { zoom: number; panX: number; panY: number } {
  const bruto = Math.max(1, Math.min(4, Number(c.zoom) || 1));
  const zoom = bruto < 1.001 ? 1 : bruto;
  const tope = (zoom - 1) / 2;
  const acotar = (v: unknown) => Math.max(-tope, Math.min(tope, Number(v) || 0));
  return { zoom, panX: zoom === 1 ? 0 : acotar(c.panX), panY: zoom === 1 ? 0 : acotar(c.panY) };
}

/**
 * El trozo de filtro de FFmpeg que aplica el zoom y el encuadre a un cuadro de `ancho`x`alto` que
 * ya llena la pantalla. '' sin zoom (el comando queda como siempre). Se amplía y se recorta la
 * ventana que en el preview queda dentro del cuadro: el punto p va a centro + zoom·(p − centro) + pan.
 */
export function filtroZoomDeCapa(c: Pick<Capa, 'zoom' | 'panX' | 'panY'>, ancho: number, alto: number): string {
  const { zoom, panX, panY } = encuadreDeCapa(c);
  if (zoom === 1) return '';
  const par = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const zw = par(ancho * zoom), zh = par(alto * zoom);
  const x = Math.max(0, Math.min(zw - ancho, Math.round((zoom - 1) * ancho / 2 - panX * ancho)));
  const y = Math.max(0, Math.min(zh - alto, Math.round((zoom - 1) * alto / 2 - panY * alto)));
  return `,scale=${zw}:${zh},crop=${ancho}:${alto}:${x}:${y}`;
}

export type Tramo = { desde: number; hasta: number };

const FPS = 30;
/** A cuanto de un corte se pega sola una capa (o su borde), en segundos. */
export const IMAN_CORTE = 0.35;
/** La capa mas corta que se deja: 3 fotogramas. */
const MINIMA = 3 / FPS;

const num = (v: unknown, defecto = 0) => (Number.isFinite(Number(v)) ? Number(v) : defecto);
export const aFotograma = (t: number) => Math.round(t * FPS) / FPS;

/** Lo que se carga de un proyecto. Lo raro se descarta en vez de romper la pantalla. */
export function capasValidas(valor: unknown): Capa[] {
  if (!Array.isArray(valor)) return [];
  const salida: Capa[] = [];
  for (const v of valor.slice(0, 200)) {
    if (!v || typeof v.ruta !== 'string' || !v.ruta || typeof v.id !== 'string') continue;
    const duracion = num(v.duracion);
    if (!(duracion > 0)) continue;
    salida.push({
      id: v.id, ruta: v.ruta,
      nombre: typeof v.nombre === 'string' && v.nombre ? v.nombre : v.ruta.split(/[\\/]/).pop() || 'clip',
      pista: Math.max(2, Math.round(num(v.pista, 2))),
      inicio: Math.max(0, num(v.inicio)), duracion,
      desde: Math.max(0, num(v.desde)),
      duracionArchivo: Math.max(0, num(v.duracionArchivo)),
      ...(num(v.cubre) > 0 ? { cubre: num(v.cubre) } : {}),
      ...(typeof v.thumbnailUrl === 'string' && v.thumbnailUrl ? { thumbnailUrl: v.thumbnailUrl } : {}),
      ...(num(v.zoom) > 1 ? encuadreDeCapa(v) : {}),
      ...(v.espejo === true ? { espejo: true } : {}),
      ...(typeof v.transicionEntrada === 'string' && v.transicionEntrada ? { transicionEntrada: v.transicionEntrada } : {}),
      ...(typeof v.transicionSalida === 'string' && v.transicionSalida ? { transicionSalida: v.transicionSalida } : {}),
      ...(typeof v.origen === 'string' && v.origen ? { origen: v.origen.slice(0, 40) } : {}),
      ...(v.sinSubtitulos === true ? { sinSubtitulos: true } : {}),
    });
  }
  return salida;
}

/** Los cortes del montaje de abajo: el principio y el final de cada clip, sin repetir. */
export function cortesDelMontaje(clips: ReadonlyArray<{ startSeconds?: number; durationSeconds?: number }>): number[] {
  const set = new Set<number>([0]);
  for (const c of clips ?? []) {
    const a = num(c.startSeconds), d = num(c.durationSeconds);
    if (!(d > 0)) continue;
    set.add(aFotograma(a));
    set.add(aFotograma(a + d));
  }
  return [...set].sort((x, y) => x - y);
}

/** El corte mas cercano a `t` si esta a menos de `iman`; si no, `t` tal cual (al fotograma). */
export function pegarACorte(t: number, cortes: ReadonlyArray<number>, iman = IMAN_CORTE): number {
  let mejor = t, dist = iman;
  for (const c of cortes) {
    const d = Math.abs(c - t);
    if (d <= dist) { dist = d; mejor = c; }
  }
  return aFotograma(Math.max(0, mejor));
}

const seSolapan = (a: Tramo, b: Tramo) => a.desde < b.hasta - 1e-6 && b.desde < a.hasta - 1e-6;

/** La pista libre mas baja (desde la 2) para un tramo, sin contar la capa `excepto`. */
export function pistaLibre(capas: ReadonlyArray<Capa>, tramo: Tramo, excepto?: string): number {
  for (let pista = 2; pista < 50; pista++) {
    const ocupada = capas.some((c) => c.id !== excepto && c.pista === pista &&
      seSolapan(tramo, { desde: c.inicio, hasta: c.inicio + c.duracion }));
    if (!ocupada) return pista;
  }
  return 50;
}

/**
 * Una capa nueva soltada en el segundo `t`. Empieza en el corte mas cercano (si esta cerca) y
 * dura lo que dura el video, sin pasar del final del montaje. Va a la primera pista libre.
 */
export function capaSoltada(o: {
  id: string; ruta: string; nombre: string; duracionArchivo: number; thumbnailUrl?: string;
  t: number; cortes: ReadonlyArray<number>; finVideo: number; capas: ReadonlyArray<Capa>;
  /**
   * ENTERA (John, 09-11-2026: «se recorta solo, esto está mal: que suba completo y yo lo edito
   * manualmente»): la capa dura todo el archivo aunque pase del final del video; lo que sobre no
   * sale al exportar. Sin `entera` (el comportamiento de antes) se corta en `finVideo`.
   */
  entera?: boolean;
}): Capa | null {
  if (!(o.duracionArchivo > 0) || !(o.finVideo > 0)) return null;
  const inicio = Math.min(pegarACorte(Math.max(0, o.t), o.cortes), aFotograma(o.finVideo - MINIMA));
  let fin = o.entera ? inicio + o.duracionArchivo : Math.min(inicio + o.duracionArchivo, o.finVideo);
  // El final tambien se pega a un corte si cae cerca, pero nunca mas alla de lo que da el archivo.
  const finPegado = pegarACorte(fin, o.cortes);
  if (!o.entera && finPegado <= inicio + o.duracionArchivo + 1e-6 && finPegado > inicio + MINIMA) fin = finPegado;
  const duracion = aFotograma(fin - inicio);
  if (!(duracion >= MINIMA)) return null;
  const pista = pistaLibre(o.capas, { desde: inicio, hasta: inicio + duracion });
  return { id: o.id, ruta: o.ruta, nombre: o.nombre, pista, inicio, duracion, desde: 0,
    duracionArchivo: o.duracionArchivo, ...(o.thumbnailUrl ? { thumbnailUrl: o.thumbnailUrl } : {}) };
}

/** Lo que ocupa una capa en el archivo: `cubre` si va ralentizada, si no su duracion. */
export const segundosDeArchivo = (c: Capa) => (c.cubre && c.cubre > 0 ? c.cubre : c.duracion);

/**
 * Mover una capa: el principio se pega al corte mas cercano y, si no cabe en su pista, sube a la
 * primera libre. Nunca antes de 0 ni mas alla del final del video.
 */
export function moverCapa(capas: ReadonlyArray<Capa>, id: string, inicioDeseado: number, cortes: ReadonlyArray<number>, finVideo: number): Capa[] {
  return capas.map((c) => {
    if (c.id !== id) return c;
    // Se pega el borde que este mas cerca de un corte: el principio o el final. Solo cuenta un
    // borde que de verdad cae cerca de un corte (si no, «pegarlo» no lo mueve y ganaria siempre).
    const aCorte = (t: number) => {
      let d = Infinity;
      for (const k of cortes) d = Math.min(d, Math.abs(k - t));
      return d <= IMAN_CORTE ? d : Infinity;
    };
    const dIni = aCorte(Math.max(0, inicioDeseado));
    const dFin = aCorte(inicioDeseado + c.duracion);
    let inicio = aFotograma(Math.max(0, inicioDeseado));
    if (dIni <= dFin && dIni < Infinity) inicio = pegarACorte(Math.max(0, inicioDeseado), cortes);
    else if (dFin < Infinity) inicio = aFotograma(pegarACorte(inicioDeseado + c.duracion, cortes) - c.duracion);
    inicio = Math.max(0, Math.min(inicio, aFotograma(finVideo - c.duracion)));
    const tramo = { desde: inicio, hasta: inicio + c.duracion };
    const libre = capas.some((o) => o.id !== id && o.pista === c.pista && seSolapan(tramo, { desde: o.inicio, hasta: o.inicio + o.duracion }));
    return { ...c, inicio, pista: libre ? pistaLibre(capas, tramo, id) : c.pista };
  });
}

/**
 * Recortar una capa por un borde. Por la izquierda se come principio del archivo (`desde` sube);
 * por la derecha, el final. Los bordes se pegan a los cortes. No se puede estirar mas alla del
 * archivo. Una capa ralentizada pierde la camara lenta al recortarla: pasa a ir a velocidad normal.
 */
export function recortarCapa(capas: ReadonlyArray<Capa>, id: string, borde: 'izquierda' | 'derecha', t: number, cortes: ReadonlyArray<number>, finVideo: number,
  /** En segundos. La pantalla pasa 10 px (0 con Alt) para que el borde no salte de corte en corte. */
  iman = IMAN_CORTE): Capa[] {
  return capas.map((c) => {
    if (c.id !== id) return c;
    const { cubre: _cubre, ...base } = c;
    const fin = c.inicio + c.duracion;
    if (borde === 'derecha') {
      const maxFin = Math.min(finVideo, c.inicio + (c.duracionArchivo - c.desde || c.duracion));
      const nuevoFin = Math.max(c.inicio + MINIMA, Math.min(pegarACorte(t, cortes, iman), maxFin));
      return { ...base, duracion: aFotograma(nuevoFin - c.inicio) };
    }
    const minInicio = Math.max(0, c.inicio - c.desde);
    const nuevoInicio = Math.min(fin - MINIMA, Math.max(pegarACorte(t, cortes, iman), minInicio));
    const corrido = nuevoInicio - c.inicio;
    return { ...base, inicio: aFotograma(nuevoInicio), desde: Math.max(0, c.desde + corrido), duracion: aFotograma(fin - nuevoInicio) };
  });
}

/**
 * COLOCAR UNA CAPA AL SOLTARLA tras arrastrarla (09-11-2026, «que se mueva fluido como en CapCut»).
 *
 * - `iman` en SEGUNDOS: quien llama lo saca de unos pocos pixeles de pantalla (10 px), asi el iman
 *   es igual de suave con cualquier zoom. 0 = sin iman (Alt pulsado). Se pega el borde (principio o
 *   final) que este mas cerca de un corte o del cabezal, solo si esta dentro del iman.
 * - `pista`: la fila donde se solto. Un numero = esa pista (o la primera libre por encima si ahi
 *   choca con otra); 'nueva' = una pista nueva por encima de todas.
 * Sin tope por el final del montaje: John coloca y recorta a mano.
 */
export function colocarCapa(capas: ReadonlyArray<Capa>, id: string, inicioDeseado: number,
  pista: number | 'nueva', puntos: ReadonlyArray<number>, iman: number): Capa[] {
  const c = capas.find((x) => x.id === id);
  if (!c) return [...capas];
  let inicio = Math.max(0, inicioDeseado);
  if (iman > 0) {
    let mejor = iman, ajuste = 0;
    for (const p of puntos) {
      const dIni = Math.abs(p - inicio), dFin = Math.abs(p - (inicio + c.duracion));
      if (dIni < mejor) { mejor = dIni; ajuste = p - inicio; }
      if (dFin < mejor) { mejor = dFin; ajuste = p - (inicio + c.duracion); }
    }
    inicio = Math.max(0, inicio + ajuste);
  }
  inicio = aFotograma(inicio);
  const tramo = { desde: inicio, hasta: inicio + c.duracion };
  const maxPista = capas.reduce((m, x) => (x.id !== id ? Math.max(m, x.pista) : m), 1);
  let destino: number;
  if (pista === 'nueva') destino = maxPista + 1;
  else {
    destino = Math.max(2, pista);
    while (capas.some((o) => o.id !== id && o.pista === destino && seSolapan(tramo, { desde: o.inicio, hasta: o.inicio + o.duracion }))) destino++;
  }
  return capas.map((x) => (x.id === id ? { ...x, inicio, pista: destino } : x));
}

/**
 * CORTAR UNA CAPA EN DOS por el segundo `t` (Ctrl+B o «Dividir», 09-11-2026). La segunda mitad
 * sigue el archivo por donde iba (su `desde` avanza), asi que lo que se ve no cambia: solo queda
 * partido en dos piezas que se mueven, recortan o borran por separado. Si iba ralentizada, cada
 * mitad conserva la misma velocidad. null si `t` no cae dentro de la capa (con 3 fotogramas de
 * margen en cada borde, para no dejar una pieza de nada).
 */
export function partirCapa(capas: ReadonlyArray<Capa>, id: string, t: number, idNuevo: string): { capas: Capa[]; izquierda: string; derecha: string } | null {
  const c = capas.find((x) => x.id === id);
  if (!c) return null;
  const corte = aFotograma(t);
  if (!(corte >= c.inicio + MINIMA && corte <= c.inicio + c.duracion - MINIMA)) return null;
  const velocidad = segundosDeArchivo(c) / c.duracion;
  const durIzq = aFotograma(corte - c.inicio);
  const durDer = aFotograma(c.inicio + c.duracion - corte);
  // La transición de ENTRADA se queda en la primera mitad y la de SALIDA en la segunda: el corte
  // nuevo es seco (si se quiere una ahí, se arrastra).
  const { transicionEntrada, transicionSalida, ...resto } = c;
  const izquierda: Capa = { ...resto, duracion: durIzq, ...(c.cubre ? { cubre: durIzq * velocidad } : {}),
    ...(transicionEntrada ? { transicionEntrada } : {}) };
  const derecha: Capa = { ...resto, id: idNuevo, inicio: corte, duracion: durDer, desde: c.desde + durIzq * velocidad,
    ...(c.cubre ? { cubre: durDer * velocidad } : {}), ...(transicionSalida ? { transicionSalida } : {}) };
  const salida: Capa[] = [];
  for (const x of capas) {
    if (x.id === id) salida.push(izquierda, derecha);
    else salida.push(x);
  }
  return { capas: salida, izquierda: izquierda.id, derecha: derecha.id };
}

/** La capa que se ve en el segundo `t`: la de la pista mas alta que lo cubra. */
export function capaEn(capas: ReadonlyArray<Capa>, t: number): Capa | null {
  let arriba: Capa | null = null;
  for (const c of capas) {
    if (t >= c.inicio && t < c.inicio + c.duracion && (!arriba || c.pista > arriba.pista)) arriba = c;
  }
  return arriba;
}

/** El segundo del archivo que toca enseñar de una capa en el segundo `t` del video. */
export function segundoDeArchivo(c: Capa, t: number): number {
  const velocidad = segundosDeArchivo(c) / c.duracion;
  return c.desde + Math.max(0, t - c.inicio) * velocidad;
}

/** Los tramos que tapa alguna capa, juntos y ordenados. */
export function tramosDeCapas(capas: ReadonlyArray<Capa>): Tramo[] {
  const t = capas.map((c) => ({ desde: c.inicio, hasta: c.inicio + c.duracion })).sort((a, b) => a.desde - b.desde);
  const juntos: Tramo[] = [];
  for (const x of t) {
    const u = juntos[juntos.length - 1];
    if (u && x.desde <= u.hasta + 1e-9) u.hasta = Math.max(u.hasta, x.hasta);
    else juntos.push({ ...x });
  }
  return juntos;
}

/** `tramos` menos lo que tapan `quitar`. Para los subtitulos: sobre una capa SI salen. */
export function restarTramos(tramos: ReadonlyArray<Tramo>, quitar: ReadonlyArray<Tramo>): Tramo[] {
  let resto: Tramo[] = tramos.map((x) => ({ ...x }));
  for (const q of quitar) {
    const siguiente: Tramo[] = [];
    for (const r of resto) {
      if (!seSolapan(r, q)) { siguiente.push(r); continue; }
      if (r.desde < q.desde) siguiente.push({ desde: r.desde, hasta: q.desde });
      if (r.hasta > q.hasta) siguiente.push({ desde: q.hasta, hasta: r.hasta });
    }
    resto = siguiente;
  }
  return resto.filter((x) => x.hasta - x.desde > 1e-6);
}

/** Un trozo del video final: o el montaje de abajo, o una capa. En FOTOGRAMAS, para no descuadrar. */
export type TramoDeVideo = { desdeFot: number; hastaFot: number; capa: Capa | null };

/**
 * EL VIDEO FINAL PARTIDO EN TRAMOS: montaje, capa, montaje, capa... En cada fotograma manda la
 * capa de la pista mas alta que lo cubra; donde no hay ninguna, el montaje.
 *
 * POR QUE TRAMOS Y NO `overlay`. Las capas tapan la pantalla entera, asi que no hace falta mezclar
 * dos imagenes: basta con decidir de quien es cada fotograma. Con `overlay` y una capa que empieza
 * en el segundo 20, FFmpeg guardaba en memoria todos los fotogramas del montaje hasta llegar ahi
 * (medido 09-11-2026 con dos descargas VP9 de 1080x1920: casi 1 GB y el archivo parado). Por tramos,
 * cada trozo se hace aparte, con sus fotogramas exactos, igual que el export hace con los clips.
 */
export function tramosDelVideo(capas: ReadonlyArray<Capa>, totalFotogramas: number): TramoDeVideo[] {
  const total = Math.max(0, Math.round(totalFotogramas));
  if (!total) return [];
  // De quien es cada fotograma. Los videos de CIPHER son de minutos: un array asi cuesta nada.
  const dueno: (Capa | null)[] = new Array(total).fill(null);
  const orden = [...capas].sort((a, b) => a.pista - b.pista);
  for (const c of orden) {
    const a = Math.max(0, Math.round(c.inicio * FPS));
    const b = Math.min(total, Math.round((c.inicio + c.duracion) * FPS));
    for (let f = a; f < b; f++) dueno[f] = c; // la pista mas alta se aplica la ultima y gana
  }
  const tramos: TramoDeVideo[] = [];
  for (let f = 0; f < total; f++) {
    const u = tramos[tramos.length - 1];
    if (u && u.capa === dueno[f]) u.hastaFot = f + 1;
    else tramos.push({ desdeFot: f, hastaFot: f + 1, capa: dueno[f] });
  }
  return tramos;
}

/**
 * El segundo del ARCHIVO de la capa por el que empieza un tramo suyo. Si una capa de arriba le
 * corto un trozo por el medio, el tramo de despues no arranca en `desde`, sino mas adelante.
 */
export function inicioEnArchivo(c: Capa, desdeFot: number): number {
  return segundoDeArchivo(c, desdeFot / FPS);
}
