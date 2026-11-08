/**
 * EL REPARTO DE LOS PORCENTAJES DE LA MEZCLA, EN UN SOLO SITIO.
 *
 * Al mover un deslizador, lo que queda hasta 100 se reparte entre las otras fuentes en
 * proporción a lo que ya tenían. Estaba escrito dos veces -- el panel del proyecto
 * (`handleWeightChange`) y el de Crear IA -- y las dos con el mismo fallo: cada parte se
 * redondeaba por su cuenta y la ÚLTIMA se llevaba lo que sobrase, que podía ser negativo.
 *
 * MEDIDO en el proyecto gfgggg (6-11-2026): con 33 / 33 / 34 / 0 y Visuales movido a 35,
 * sobran 65 para Original, Stock y Motion; Original = round(32,5) = 33, Stock = 33, y a
 * Motion le quedaba 65 - 66 = -1. El panel sumaba 100 y dejaba lanzar, y `validarMezcla`
 * rechazaba el montaje por el porcentaje negativo. El proyecto se quedó sin montar.
 *
 * AHORA, RESTO MAYOR: cada parte se redondea hacia ABAJO y los puntos que faltan para llegar
 * al total van, de uno en uno, a quien tenía más decimales (a igualdad, al primero). Así
 * ninguna parte puede bajar de 0 y la suma es siempre exactamente 100.
 */

/** Reparte `total` en enteros proporcionales a `pesos`, sin negativos y sumando exacto. */
export function repartirEnteros(total: number, pesos: number[]): number[] {
  const t = Math.max(0, Math.round(total));
  const limpios = pesos.map(p => (Number.isFinite(p) && p > 0 ? p : 0));
  const suma = limpios.reduce((a, b) => a + b, 0);
  if (!limpios.length) return [];
  // Sin pesos previos se reparte a partes iguales, que es lo que hacía el código de antes.
  const base = suma > 0 ? limpios : limpios.map(() => 1);
  const sumaBase = base.reduce((a, b) => a + b, 0);
  const exactas = base.map(p => (p / sumaBase) * t);
  const partes = exactas.map(x => Math.floor(x));
  let faltan = t - partes.reduce((a, b) => a + b, 0);
  const orden = exactas.map((x, i) => ({ i, dec: x - Math.floor(x) }))
    .sort((a, b) => b.dec - a.dec || a.i - b.i);
  for (let k = 0; faltan > 0; k = (k + 1) % orden.length, faltan--) partes[orden[k].i]++;
  return partes;
}

/**
 * LIMPIA UN REPARTO GUARDADO CON NEGATIVOS, al abrir el proyecto.
 *
 * Arreglar el reparto no arregla lo que ya se guardo con el fallo: gfgggg quedo en disco con
 * 33 / 33 / 35 / -1, y al abrirlo se cargaba tal cual y el montaje se volvia a negar. Si alguna
 * fuente viva trae un negativo, pasa a 0 y las vivas se reajustan en proporcion hasta sumar 100
 * (gfgggg queda en 33 / 33 / 34 / 0). Sin negativos se devuelve TAL CUAL: un proyecto sano no se
 * toca, ni siquiera si su suma no da 100, porque eso lo dice el panel y lo decide John.
 */
export function sanearPesos(pesos: number[], vivas: number[]): number[] {
  if (!vivas.some(i => Number(pesos[i]) < 0)) return pesos;
  const s = pesos.map((p, i) => (vivas.includes(i) ? Math.max(0, Number(p) || 0) : Number(p) || 0));
  const partes = repartirEnteros(100, vivas.map(i => s[i]));
  vivas.forEach((i, k) => { s[i] = partes[k]; });
  return s;
}

/**
 * Pone la fuente `indice` a `valor` (0-100) y reparte el resto entre las demás de `vivas`.
 * Las ranuras que no están en `vivas` quedan a 0, igual que antes. Devuelve cinco ranuras:
 * [Original, Stock, IA, Visuales, Motion].
 */
export function repartirPesos(pesos: number[], indice: number, valor: number, vivas: number[]): number[] {
  const v = Math.max(0, Math.min(100, Math.round(Number(valor) || 0)));
  const otras = vivas.filter(i => i !== indice);
  const s = [0, 0, 0, 0, 0];
  s[indice] = v;
  const partes = repartirEnteros(100 - v, otras.map(i => Number(pesos[i]) || 0));
  otras.forEach((i, k) => { s[i] = partes[k]; });
  return s;
}
