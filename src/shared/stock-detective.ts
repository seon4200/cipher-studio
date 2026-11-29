/**
 * DETECTIVE CON STOCK (20-11-2026, docs/ESTILO-DETECTIVE.md). John: «Motion Detective se une a vídeos de stock, para que
 * no queden tan vacíos»; «cuando hay varias imágenes va un fondo y las cosas más calmadas, pero cuando hay fondo y poco texto
 * se coloca vídeo».
 *
 * `detective/stock_detective.py` deja un vídeo por cada clip de STOCK del montaje, y aquí se convierten en CAPAS encima
 * (`shared/capas.ts`): el montaje de abajo no se toca (ni el reparto entre fuentes ni la descarga del stock), salen en la
 * vista previa y en el export, se quitan con Ctrl+Z y se rehacen juntas con el botón 🕵️.
 *
 * Puro (sin Electron ni Node): lo usan la ventana, el export y `tests/stock-detective.cjs`.
 */
import { type Capa, type Tramo, pistaLibre, tramosDeCapas, restarTramos } from './capas';

export type TipoStockDetective = 'detective' | 'detective-stock' | 'stock';
/** Lo que escribe `stock_detective.py` en su manifiesto, una por clip de stock. Tiempos en segundos del vídeo final. */
export type CapaStockDetective = {
  sceneId: string; clipId: string; inicio: number; duracion: number; ruta: string;
  tipo: TipoStockDetective; sinSubtitulos: boolean;
};

export const ORIGEN_STOCK_DETECTIVE = 'stock-detective';

const NOMBRES: Record<TipoStockDetective, string> = {
  'detective-stock': 'Detective sobre stock',
  detective: 'Tablero del Detective',
  stock: 'Stock con cosas',
};

/** Las capas del proyecto sin las del Detective con stock (las de John, intactas). */
export function quitarStockDetective(actuales: ReadonlyArray<Capa>): Capa[] {
  return actuales.filter((c) => c.origen !== ORIGEN_STOCK_DETECTIVE);
}

/**
 * Las capas del proyecto con las del Detective puestas: las de una pasada anterior se cambian por las nuevas y las que
 * puso John a mano se quedan donde están. Cada una va a la primera pista libre en su tramo, así que nunca pisa otra.
 */
export function capasConStockDetective(actuales: ReadonlyArray<Capa>, nuevas: ReadonlyArray<CapaStockDetective>,
  nuevoId: () => string): Capa[] {
  const salida = quitarStockDetective(actuales);
  for (const n of [...nuevas].sort((a, b) => a.inicio - b.inicio)) {
    const inicio = Number(n.inicio), duracion = Number(n.duracion);
    if (!(duracion > 0) || !(inicio >= 0) || typeof n.ruta !== 'string' || !n.ruta) continue;
    const tramo: Tramo = { desde: inicio, hasta: inicio + duracion };
    salida.push({
      id: nuevoId(), ruta: n.ruta, nombre: '🕵️ ' + (NOMBRES[n.tipo] || 'Detective'),
      pista: pistaLibre(salida, tramo), inicio, duracion, desde: 0, duracionArchivo: duracion,
      origen: ORIGEN_STOCK_DETECTIVE, ...(n.sinSubtitulos ? { sinSubtitulos: true } : {}),
    });
  }
  return salida;
}

/** Une dos listas de tramos en una, ordenada y sin solapes. */
export function unirTramos(a: ReadonlyArray<Tramo>, b: ReadonlyArray<Tramo>): Tramo[] {
  const t = [...a, ...b].filter((x) => x.hasta > x.desde).map((x) => ({ ...x })).sort((x, y) => x.desde - y.desde);
  const juntos: Tramo[] = [];
  for (const x of t) {
    const u = juntos[juntos.length - 1];
    if (u && x.desde <= u.hasta + 1e-9) u.hasta = Math.max(u.hasta, x.hasta);
    else juntos.push(x);
  }
  return juntos;
}

/**
 * DONDE SE CALLAN LOS SUBTÍTULOS, con capas encima. `sinSubtituloAbajo` son los tramos del montaje donde ya se callan
 * (Visuales y Motion). Una capa normal los vuelve a abrir mientras dura (sobre un vídeo de encima sí salen); una capa del
 * Detective (`sinSubtitulos`) los cierra, porque ya lleva su propio título. La MISMA cuenta en la vista previa y en el export.
 */
export function tramosSinSubtitulosConCapas(sinSubtituloAbajo: ReadonlyArray<Tramo>, capas: ReadonlyArray<Capa>): Tramo[] {
  const reabren = capas.filter((c) => !c.sinSubtitulos);
  const cierran = capas.filter((c) => c.sinSubtitulos);
  return unirTramos(restarTramos(sinSubtituloAbajo, tramosDeCapas(reabren)), tramosDeCapas(cierran));
}

/** La última línea «RESULTADO {...}» de `stock_detective.py`; null si no la hay o no se entiende. */
export function leerResultadoStockDetective(texto: string): { ok: boolean; motivo: string; capas: number } | null {
  const lineas = String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith('RESULTADO '));
  if (!lineas.length) return null;
  try {
    const j = JSON.parse(lineas[lineas.length - 1].slice('RESULTADO '.length));
    return { ok: j.ok === true, motivo: String(j.motivo || ''), capas: Number(j.capas) || 0 };
  } catch { return null; }
}
