// CIPHER · tanda 003 · R59–R68 — diez movimientos de guion que el catálogo no tenía.
//
// ── DE DÓNDE SALEN ───────────────────────────────────────────────────────────────────────────
// No de una corazonada. John subió seis vídeos de su género —llave dinamométrica, aspirina en un
// infarto, fecundación, el atasco en la salida de emergencia, los mosquitos con favoritos, los
// agentes de YouTube—, se transcribieron, y se buscó qué MOVIMIENTOS DE GUION repiten. Luego se
// leyeron las setenta descripciones del catálogo una por una para ver cuáles no estaban servidos.
//
// Antes se había intentado sacarlo de los datos: 1.375 escenas reales decididas por Jev, de las
// que 200 se resolvieron con confianza por debajo de 0,30. Agrupadas por tema no dieron señal
// —18 % mal servidas entre las concretas, 14 % entre las abstractas, ruido—. Estos diez no los
// habría encontrado ahí, y la razón es interesante: **el director nunca llegó a pedirlos porque
// no existía plantilla**, así que no aparecen en el registro.
//
//   R59  la analogía cotidiana     4 de 6: «como tumbar una caja llena de libros», «como un
//                                  parche», «como una llave», «con hombros en vez de granos»
//   R60  el desmentido             4 de 6: «no lleva pilas ni chips», «no es una impresión»
//   R61  el experimento            170 soldados y una puerta de 75 cm; medias de nylon en túneles
//   R62  dos hipótesis en pie      «un estudio con gemelos dice que se hereda, otro que son las
//                                  bacterias. Las dos ideas siguen en pie»
//   R63  proporción desigual       «de cientos de millones, sólo unos cientos llegan»
//   R64  el matiz final            «el click sólo avisa»; «no te saca antes, te saca de pie»
//   R65  el bloqueo                la aspirina taponando la COX-1; la columna absorbiendo el peso
//   R66  la onda que se propaga    el calcio cruzando el óvulo; las oleadas ante la puerta
//   R67  el inventario con función «dentro sólo hay un muelle y una pieza»; «11 agentes, cada
//                                  uno hace un solo trabajo»
//   R68  probaron varias, una falló «tres sitios: en dos mejor, en el tercero peor»
//
// ── LO QUE YA SE APRENDIÓ Y AQUÍ SE DA POR HECHO ─────────────────────────────────────────────
//  · Densidad: seis elementos enlazados mínimo. La densidad sale de GEOMETRÍA y de MÁS HUECOS,
//    nunca de texto decorativo — un texto que el motor dibuja y Cipher no escribe sale con las
//    palabras del ejemplo y el validador lo marca.
//  · La foto deriva y hace zoom dentro de su marco (tabla `DERIVA`), como en r01-r28.
//  · El acento lo manda el preset: `ACC` en todo el dibujo, no escrito a mano.
//  · Grises FRÍOS NEUTROS. Teñirlos hacia el acento sobre negro da pardo y oliva.
//  · Huecos `photo`, nunca `cutout`. Todo legible con los huecos vacíos.
//  · Sin `values` en editableFields: quien lo declara no se ofrece jamás (`local-catalog.ts:71`).

const main = document.getElementById('c');
let c = main.getContext('2d');
const W = 1080, H = 1920, DESIGN = 3;
const C = { bg: '#0a0b0b', ink: '#171d21', panel: '#161c20', panel2: '#1f272c', white: '#fffefa', dim: '#8d9aa0',
  blue: '#55b7ff', orange: '#ff955f', teal: '#41debc', gold: '#eebd44', line: '#5d6b72', paper: '#fffefa',
  glass: 'rgba(255,255,255,.07)' };

// ── Tiempo ───────────────────────────────────────────────────────────────────────────────────
const clamp = x => Math.max(0, Math.min(1, x));
const easeOut = x => 1 - Math.pow(1 - clamp(x), 3);
const back = x => { x = clamp(x); return 1 + 2.5 * Math.pow(x - 1, 3) + 1.5 * Math.pow(x - 1, 2); };
const T = (u, d, len = .5) => clamp((u - d) / len);

// ── Estado ───────────────────────────────────────────────────────────────────────────────────
let SC = null, IMG = {}, BG = null;
// El acento EN USO, puesto por `renderAt` desde el `accent` del preset.
let ACC = C.blue;
const lab = i => String((SC && SC.labels && SC.labels[i]) || '').trim();

// ── ICONOS ───────────────────────────────────────────────────────────────────────────────────
// `ICONOS`, `dibujarIcono` y `Path2D` los inyecta render.cjs. Una ranura de icono NO abre un
// hueco nuevo: ocupa un sitio que YA se dibujaba -- un disco, una caja, un eslabon -- y si viene
// vacia se pinta lo de siempre. Por eso una escena sin `icons` sale EXACTAMENTE igual que antes.
// Es la misma mecanica de r29-r48, y el catalogo es el mismo: 1.555 iconos de lucide.
const CAT = (typeof ICONOS !== 'undefined' && ICONOS) || {};
const PINTA = typeof dibujarIcono === 'function' ? dibujarIcono : null;
const P2D = typeof Path2D !== 'undefined' ? Path2D : null;
function icon(k, x, y, lado, col, o = {}) {
  if (!PINTA || !P2D) return false;
  const n = String((SC && SC.icons && SC.icons[k]) || '').trim();
  if (!n) return false;
  return PINTA(c, P2D, CAT, n, x - lado / 2, y - lado / 2, lado, { color: col, grosor: o.grosor ?? 1.8 });
}

// ── LA CIFRA LA PONE EL DIRECTOR, NO LA PLANTILLA ────────────────────────────────────────────
// Un campo de puntos esta contando algo, y sin cifra no se sabe que. Pero el motor NO puede
// escribir numeros: un texto que Cipher no escribe sale con las palabras del ejemplo.
//
// La salida es al reves: la cifra va en el ROTULO, que si escribe el director, y el DIBUJO LA
// OBEDECE. Si el rotulo dice "SOLO 7", se marcan siete puntos. Asi el numero y lo que se ve no
// pueden contradecirse, que es lo que pasaria si cada uno fuese por su lado.
function cifraDe(i, porDefecto) {
  const m = lab(i).match(/\d[\d., ]*/);
  if (!m) return porDefecto;
  const n = parseInt(m[0].replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) && n > 0 ? n : porDefecto;
}
const cap = () => String((SC && SC.caption) || '').trim();

// ── Primitivas ───────────────────────────────────────────────────────────────────────────────
function box(x, y, w, h, r = 24, fill = C.panel, stroke = null, sw = 2) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = sw; c.stroke(); }
}
function disk(x, y, r, fill, stroke = null, sw = 2) {
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = sw; c.stroke(); }
}
function write(s, x, y, size, col, o = {}) {
  const { w = 700, fam = 'Sans', align = 'left', max = 900, min = 18 } = o;
  c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic';
  let z = size; c.font = `${w} ${z}px ${fam}`;
  while (z > min && c.measureText(String(s)).width > max) { z -= 2; c.font = `${w} ${z}px ${fam}`; }
  c.fillText(String(s), x, y);
}
function upTo(pts, p) {
  if (p >= 1) return pts;
  if (p <= 0) return [pts[0]];
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const goal = L[L.length - 1] * p, out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (L[i] <= goal) { out.push(pts[i]); continue; }
    const k = (goal - L[i - 1]) / (L[i] - L[i - 1]);
    out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]);
    break;
  }
  return out;
}
function line(points, col = C.white, w = 5, dash = [], p = 1) {
  if (p <= 0) return;
  const pts = upTo(points, p);
  c.beginPath(); c.moveTo(...pts[0]); for (const q of pts.slice(1)) c.lineTo(...q);
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.setLineDash(dash); c.stroke(); c.setLineDash([]);
}
function pop(u, d, fn, o = {}) {
  const p = easeOut(T(u, d, o.len ?? .5)); if (p <= 0) return;
  const s0 = o.from ?? .9, s = s0 + (1 - s0) * p, ox = o.x ?? 0, oy = o.y ?? 0;
  c.save(); c.globalAlpha *= p;
  c.translate(ox + (o.dx ?? 0) * (1 - p), oy + (o.dy ?? 22) * (1 - p)); c.scale(s, s); c.translate(-ox, -oy);
  fn(p); c.restore();
}

// ── Inventario de apoyo ──────────────────────────────────────────────────────────────────────
function panel(u, d, x, y, w, h, col, o = {}) {
  pop(u, d, () => {
    box(x, y, w, h, o.r ?? 28, C.glass, '#ffffff33', 3);
    if (o.filo !== false) box(x, y, w, 6, 3, col + 'cc');
  }, { x: x + w / 2, y: y + h / 2, from: .95, dy: 24, len: o.len ?? .55 });
}
function rejilla(x, y, w, h, paso = 44, col = '#ffffff1c') {
  c.save(); c.beginPath(); c.roundRect(x, y, w, h, 24); c.clip();
  for (let j = y + paso * .6; j < y + h; j += paso)
    for (let i = x + paso * .6; i < x + w; i += paso) { c.beginPath(); c.arc(i, j, 2.4, 0, Math.PI * 2); c.fillStyle = col; c.fill(); }
  c.restore();
}
function trama(x, y, w, h, col = '#ffffff22', paso = 26) {
  if (h <= 2 || w <= 2) return;
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  for (let i = -h; i < w + h; i += paso) line([[x + i, y], [x + i + h, y + h]], col, 2);
  c.restore();
}
function regla(x, y, h, n = 5, col = '#ffffff55', largo = 22) {
  for (let i = 0; i <= n; i++) {
    const yy = y + h * i / n, L = i % 2 ? largo * .55 : largo;
    line([[x, yy], [x + L, yy]], col, i % 2 ? 2 : 3);
  }
  line([[x, y], [x, y + h]], col, 2);
}
function escuadras(caja, col, p = 1, g = 60) {
  if (p <= 0) return;
  const [x0, y0, x1, y1] = caja, m = 22 * (1 - p);
  c.save(); c.globalAlpha *= Math.min(1, p * 1.3);
  [[x0 - m, y0 - m, 1, 1], [x1 + m, y0 - m, -1, 1], [x0 - m, y1 + m, 1, -1], [x1 + m, y1 + m, -1, -1]]
    .forEach(([x, y, sx, sy]) => line([[x + g * sx, y], [x, y], [x, y + g * sy]], col, 5));
  c.restore();
}
function guia(a, b, col = '#ffffff55', p = 1) {
  if (p <= 0) return;
  line([a, b], col, 3, [11, 13], p);
  if (p > .9) disk(b[0], b[1], 7, col);
}
function pepitas(x, y, n, col, p = 1, paso = 22) {
  if (p <= 0) return;
  for (let i = 0; i < n; i++) disk(x + i * paso, y, 5.5, i < n * p ? col : '#ffffff22');
}
function senal(points, col = C.teal, p = 1, w = 7) {
  if (p <= 0) return;
  line(points, col, w, [], p);
  if (p < .18) return;
  const pts = upTo(points, p), a = pts[pts.length - 2], b = pts[pts.length - 1];
  const v = Math.atan2(b[1] - a[1], b[0] - a[0]), L = 26;
  line([[b[0] - L * Math.cos(v - .48), b[1] - L * Math.sin(v - .48)], b,
        [b[0] - L * Math.cos(v + .48), b[1] - L * Math.sin(v + .48)]], col, w);
}
function aspas(caja, col = C.dim, p = 1, grosor = 8) {
  if (p <= 0) return;
  const [x0, y0, x1, y1] = caja;
  for (const [a, b] of [[[x0, y0], [x1, y1]], [[x1, y0], [x0, y1]]])
    line([a, [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p]], col, grosor);
}

// ── Vocabulario nuevo de esta tanda ──────────────────────────────────────────────────────────

// Sello de aprobado / rechazado. Son los dos únicos símbolos que dibuja el motor, y van sin
// letras ni cifras a propósito: un signo no es texto del ejemplo (§5.2 de los requisitos).
function visto(x, y, r, col, p = 1) {
  if (p <= 0) return;
  disk(x, y, r * (.6 + .4 * p), null, col, 5);
  line([[x - r * .42, y + r * .04], [x - r * .1, y + r * .36], [x + r * .46, y - r * .36]], col, 7, [], p);
}
function cruz(x, y, r, col, p = 1) {
  if (p <= 0) return;
  disk(x, y, r * (.6 + .4 * p), null, col, 5);
  aspas([x - r * .4, y - r * .4, x + r * .4, y + r * .4], col, p, 7);
}

// El nudo del medio: un disco con un signo. Es lo que convierte dos cosas puestas en una frase.
function puente(x, y, r, simbolo, col, p = 1) {
  if (p <= 0) return;
  const rr = r * (.75 + .25 * back(p));
  disk(x, y, rr, C.panel); disk(x, y, rr, null, col, 5);
  if (p > .55) write(simbolo, x, y + rr * .34, rr * 1.05, col, { align: 'center', max: rr * 1.7, fam: 'Sans' });
}

// Frente de onda: arcos que cruzan una superficie. Por donde ya pasó, las cosas cambiaron.
function onda(cx, cy, avance, col, p = 1, alto = 420) {
  if (p <= 0) return;
  for (let k = 0; k < 3; k++) {
    const a = avance - k * 46;
    if (a < -60) continue;
    c.save(); c.globalAlpha *= (1 - k * .3) * p;
    c.beginPath();
    for (let i = 0; i <= 18; i++) {
      const t = i / 18, y = cy - alto / 2 + alto * t;
      const x = cx + a + Math.sin(t * Math.PI) * 34;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.strokeStyle = col; c.lineWidth = k ? 4 : 8; c.lineCap = 'round'; c.stroke(); c.restore();
  }
}

// Campo de puntos: muchos, y unos pocos marcados. Para la proporcion desigual, sin cifras
// inventadas -- cuantos se marcan lo decide el rotulo (ver `cifraDe`).
//
// Tres cosas que no tenia y le faltaban para entenderse:
//  · se llena en BARRIDO DIAGONAL, como una ola, no renglon a renglon;
//  · los marcados van REPARTIDOS por todo el campo, no amontonados en la esquina de arriba;
//  · y una vez puestos LATEN, para que se vea cuales son sin tener que buscarlos.
function campo(x, y, w, h, cols, filas, marcados, col, p = 1, t = 0) {
  const px = w / cols, py = h / filas, n = cols * filas;
  // CUALES se marcan. La primera version iba saltando con `z = (z * 61 + 29) % n` y metiendo
  // lo que saliera en un conjunto hasta tener los que hacian falta. **Se colgaba**: esa
  // sucesion solo recorre todos los indices si `a - 1` es divisible por los factores primos
  // de `n`, y con n = 84 (12 x 7) no lo es, asi que cicla entre unos pocos valores. Al pedirle
  // 64 marcados de 84, el bucle no terminaba nunca. Aqui se baraja la lista entera y se cortan
  // los primeros: da igual el numero que pida el rotulo, siempre acaba.
  const orden2 = [];
  for (let k = 0; k < n; k++) orden2.push(k);
  let z = 9;
  for (let k = n - 1; k > 0; k--) {
    z = (z * 1103515245 + 12345) & 0x7fffffff;
    const j = z % (k + 1), tmp = orden2[k]; orden2[k] = orden2[j]; orden2[j] = tmp;
  }
  const sel = new Set(orden2.slice(0, Math.max(0, Math.min(marcados, n))));
  for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i;
    const orden = (i + j) / (cols + filas - 2);
    const q = clamp((p - orden * .5) * 3.4);
    if (q <= 0) continue;
    const cx = x + px * (i + .5), cy = y + py * (j + .5);
    if (sel.has(k)) {
      const late = 1 + .12 * Math.sin(t * 2.6 + k * .7);
      disk(cx, cy, 25 * q * late, col + '2e');
      disk(cx, cy, 11 * q, col);
      disk(cx, cy, 17 * q * late, null, col, 3);
    } else disk(cx, cy, 5 * q, '#4e5c64');
  }
}

// Llave que abarca un grupo y lo lleva a otro sitio.
function llave(x, y0, y1, col, p = 1, hacia = 36) {
  if (p <= 0) return;
  const ym = (y0 + y1) / 2, h = (y1 - y0) / 2 * p;
  line([[x, ym - h], [x + 16, ym - h], [x + 16, ym - 14], [x + hacia, ym],
        [x + 16, ym + 14], [x + 16, ym + h], [x, ym + h]], col, 4);
}

// Eslabón de una cadena. Apagado si la cadena ya no llega hasta él.
function nodo(x, y, r, col, encendido, p = 1) {
  if (p <= 0) return;
  const rr = r * (.7 + .3 * back(p));
  disk(x, y, rr, encendido ? col : '#3d4a51');
  if (encendido) disk(x, y, rr * .5, '#ffffff3a');
}

// ── Pildoras ─────────────────────────────────────────────────────────────────────────────────
const CHIP = {
  'R59:0': { grow: 'left', maxW: 380 }, 'R59:1': { grow: 'right', maxW: 380 },
  'R60:0': { grow: 'left', maxW: 400 }, 'R60:1': { grow: 'right', maxW: 400 },
  'R61:0': { grow: 'left', maxW: 330 }, 'R61:1': { grow: 'left', maxW: 330 }, 'R61:2': { grow: 'left', maxW: 330 },
  'R62:0': { maxW: 360 }, 'R62:1': { maxW: 360 },
  'R63:0': { grow: 'left', maxW: 380 }, 'R63:1': { grow: 'right', maxW: 300 },
  'R64:0': { grow: 'left', maxW: 420 }, 'R64:1': { grow: 'left', maxW: 420 },
  'R65:0': { grow: 'left', maxW: 360 }, 'R65:1': { grow: 'right', maxW: 360 },
  'R66:0': { grow: 'left', maxW: 380 }, 'R66:1': { grow: 'right', maxW: 380 },
  'R67:0': { maxW: 420 }, 'R67:1': { maxW: 300 }, 'R67:2': { maxW: 300 },
  'R68:0': { maxW: 300 }, 'R68:1': { maxW: 300 }, 'R68:2': { maxW: 300 },
};
function chip(i, u, d, x, y, w, col = C.blue, fg = C.bg, h = 68) {
  const s = lab(i).toUpperCase(); if (!s) return;
  const o = CHIP[SC.id + ':' + i] || {};
  c.font = '700 29px Sans';
  const need = c.measureText(s).width + 44;
  let ww = w, xx = x;
  if (need > w) {
    ww = Math.min(need, Math.max(w, o.maxW ?? 400));
    xx = o.grow === 'left' ? x : o.grow === 'right' ? x + w - ww : x - (ww - w) / 2;
  }
  if (!o.local) xx = Math.max(40, Math.min(W - 40 - ww, xx));
  pop(u, d, () => { box(xx, y, ww, h, 15, col); write(s, xx + 22, y + h * .67, 29, fg, { max: ww - 44, min: 15 }); },
    { x: xx + ww / 2, y: y + h / 2, from: .82, dy: 12, len: .4 });
}

// ── Deriva de cada foto ──────────────────────────────────────────────────────────────────────
// Variada a mano: si las veintidós derivan igual, el conjunto se siente mecánico. R60 y R64
// ALEJAN en la foto de lo que se descarta: la cámara se retira de lo que deja de valer.
const DERIVA = {
  'R59:asunto':    { travelX: -11, travelY:  -9, zoom:  .050 },
  'R59:conocido':  { travelX:  11, travelY:  -9, zoom:  .050 },
  'R60:creencia':  { travelX:   7, travelY:   6, zoom: -.038 },
  'R60:realidad':  { travelX: -10, travelY: -12, zoom:  .056 },
  'R61:montaje':   { travelX:  15, travelY: -11, zoom:  .038 },
  'R61:detalle':   { travelX:  -8, travelY:  -7, zoom:  .060 },
  'R62:una':       { travelX: -10, travelY:  -8, zoom:  .048 },
  'R62:otra':      { travelX:  10, travelY:  -8, zoom:  .048 },
  'R63:muchos':    { travelX:  12, travelY: -10, zoom:  .044 },
  'R63:pocos':     { travelX:  -8, travelY:  -8, zoom:  .062 },
  'R64:asunto':    { travelX:  10, travelY: -10, zoom:  .050 },
  'R64:matiz':     { travelX:  -9, travelY:   7, zoom: -.036 },
  'R65:cadena':    { travelX:  13, travelY:  -9, zoom:  .042 },
  'R65:tapon':     { travelX:  -8, travelY:  -8, zoom:  .060 },
  'R66:escena':    { travelX:  16, travelY: -12, zoom:  .034 },
  'R66:detalle':   { travelX:  -9, travelY:  -7, zoom:  .060 },
  'R67:conjunto':  { travelX:  12, travelY: -11, zoom:  .046 },
  'R67:pieza1':    { travelX:  -8, travelY:  -6, zoom:  .058 },
  'R67:pieza2':    { travelX:   8, travelY:  -6, zoom:  .058 },
  'R68:prueba1':   { travelX:  -9, travelY:  -9, zoom:  .052 },
  'R68:prueba2':   { travelX:   0, travelY: -11, zoom:  .056 },
  'R68:prueba3':   { travelX:   9, travelY:  -9, zoom:  .052 },
};

// ── EL HUECO DE IMAGEN ───────────────────────────────────────────────────────────────────────
function slotCard(u, d, key, x, y, w, h, angle = 0, o = {}) {
  const p = easeOut(T(u, d, o.len ?? .6)); if (p <= 0) return;
  const q = clamp(u / DESIGN);   // avance de la escena entera: mueve la foto dentro del marco
  c.save(); c.globalAlpha *= p;
  c.translate(x + w / 2 + (o.dx ?? 0) * (1 - p), y + h / 2 + (o.dy ?? 40) * (1 - p));
  c.rotate(angle + (o.spin ?? 0) * (1 - p)); const s = .92 + .08 * p; c.scale(s, s);
  c.shadowColor = '#03090cb5'; c.shadowBlur = 35; c.shadowOffsetY = 22; box(-w / 2, -h / 2, w, h, 26, C.paper);
  c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
  const m = o.margen ?? 15, ix = -w / 2 + m, iy = -h / 2 + m, iw = w - m * 2, ih = h - m * 2;
  c.save(); c.beginPath(); c.roundRect(ix, iy, iw, ih, 15); c.clip();
  const im = IMG[key];
  c.fillStyle = '#c9d0d4'; c.fillRect(ix, iy, iw, ih);
  if (im) {
    const mode = (SC.fit && SC.fit[key]) || 'cover';
    const D = DERIVA[SC.id + ':' + key] || {};
    const dz = o.zoom ?? D.zoom ?? .05, tx = o.travelX ?? D.travelX ?? 14,
          ty = o.travelY ?? D.travelY ?? -10;
    const mar = Math.max(Math.abs(tx), Math.abs(ty)) + 6;
    const k0 = mode === 'contain'
      ? Math.min(iw / im.width, ih / im.height)
      : Math.max((iw + mar * 2) / im.width, (ih + mar * 2) / im.height);
    const k = k0 * (1 + dz * q);
    c.drawImage(im, ix + (iw - im.width * k) / 2 + tx * q, iy + (ih - im.height * k) / 2 + ty * q,
                im.width * k, im.height * k);
  } else {
    c.fillStyle = '#e9eef0'; c.beginPath(); c.arc(ix + iw * .72, iy + ih * .3, Math.min(iw, ih) * .09, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(ix, iy + ih); c.lineTo(ix + iw * .3, iy + ih * .55); c.lineTo(ix + iw * .5, iy + ih * .8);
    c.lineTo(ix + iw * .72, iy + ih * .5); c.lineTo(ix + iw, iy + ih); c.closePath(); c.fill();
  }
  c.restore(); c.restore();
}
function pie(u, d, x, y, max, col = '#b9c4ca', align = 'center') {
  const s = cap(); if (!s) return;
  pop(u, d, () => write(s, x, y, 38, col, { w: 400, fam: 'Editorial', align, max, min: 24 }),
    { x, y, from: .96, dy: 14, len: .45 });
}
function costura(u, d, col) {
  const p = easeOut(T(u, d, .5));
  line([[110, 548], [970, 548]], '#ffffff2e', 3, [], p);
  if (p > .8) disk(110 + 860 * p, 548, 8, col);
}
function background() {
  if (BG) c.drawImage(BG, 0, 0, W, H); else { c.fillStyle = C.bg; c.fillRect(0, 0, W, H); }
}
function header(u, title, accent) {
  const a = easeOut(T(u, .05, .5)), b = easeOut(T(u, .2, .5));
  c.save(); c.globalAlpha *= a; write(title[0], 540, 365 + 22 * (1 - a), 77, '#f4f8fc', { align: 'center', max: 940 }); c.restore();
  c.save(); c.globalAlpha *= b; write(title[1], 540, 464 + 22 * (1 - b), 92, accent, { w: 400, fam: 'Editorial', align: 'center', max: 940 }); c.restore();
}

// ── Las diez plantillas ──────────────────────────────────────────────────────────────────────
const defs = {

  // R59 · LA ANALOGÍA COTIDIANA.
  // Lo que explicas a la izquierda, lo que ya conoces a la derecha, y el «≈» en medio. Abajo,
  // tres correspondencias punteadas: esta pieza es aquella. El orden importa — lo conocido entra
  // DESPUÉS, porque la analogía es una respuesta, no un punto de partida.
  R59: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    slotCard(u, .12, 'asunto', 110, 600, 390, 350, -.018, { dx: -30, dy: 30, len: .6 });
    slotCard(u, .42, 'conocido', 580, 600, 390, 350, .018, { dx: 30, dy: 30, len: .6 });
    escuadras([570, 590, 980, 960], ACC, easeOut(T(u, 1.0, .45)), 52);
    puente(u > .8 ? 540 : 540, 775, 58, '≈', ACC, T(u, .82, .45));
    panel(u, .95, 100, 1080, 880, 400, ACC);
    if (easeOut(T(u, .95, .55)) > .5) rejilla(110, 1090, 860, 380, 44);
    for (let i = 0; i < 3; i++) {
      const q = easeOut(T(u, 1.25 + i * .16, .45)); if (q <= 0) continue;
      const y = 1160 + i * 110, viva = i === 0;
      // Cada renglon es una pieza de un lado y su equivalente del otro, con su barra: asi la
      // fila tiene cuerpo en vez de ser dos puntos y un hilo.
      box(176, y - 26, 170, 52, 12, viva ? ACC : '#39454b');
      box(734, y - 26, 170, 52, 12, viva ? ACC : '#39454b');
      // El MISMO icono a los dos lados: eso es la analogia, dicha sin una palabra. Sin icono
      // se pinta el disco de siempre y el renglon sigue leyendose.
      const tin = viva ? C.bg : '#8d9aa0';
      icon('par' + (i + 1), 210, y, 34, tin) || disk(210, y, 11, tin);
      icon('par' + (i + 1), 870, y, 34, tin) || disk(870, y, 11, tin);
      guia([356, y], [724, y], viva ? ACC + 'cc' : '#ffffff3a', q);
    }
    chip(0, u, 1.0, 110, 990, 380, C.dim, C.bg);
    chip(1, u, 1.15, 590, 990, 380, ACC);
    pie(u, 2.1, 540, 1620, 900);
  } },

  // R60 · EL DESMENTIDO.
  // Arriba lo que se cree, y se tacha. Abajo lo que es, con su encuadre y su halo. En diagonal
  // a propósito: no son dos opciones en paralelo, es una corrección. La foto de arriba se ALEJA
  // mientras se tacha, la de abajo se acerca.
  R60: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    slotCard(u, .12, 'creencia', 130, 580, 400, 340, -.022, { dy: 30, len: .55 });
    chip(0, u, .55, 130, 950, 400, C.dim, C.bg);
    const t = easeOut(T(u, .95, .45));
    aspas([120, 570, 540, 930], C.dim, t, 9);
    senal([[330, 1060], [330, 1130], [560, 1180]], ACC, T(u, 1.25, .5), 7);
    slotCard(u, 1.4, 'realidad', 540, 1180, 420, 360, .018, { dx: 30, dy: 30, len: .6 });
    if (easeOut(T(u, 1.4, .6)) > .5) escuadras([530, 1170, 970, 1550], ACC, easeOut(T(u, 1.9, .45)), 54);
    chip(1, u, 1.95, 540, 1570, 420, ACC);
    panel(u, .7, 90, 1080, 400, 70, C.dim, { r: 20, filo: false });
    pie(u, 2.3, 540, 1740, 900);
  } },

  // R61 · EL EXPERIMENTO.
  // El montaje a la izquierda y la ficha del estudio a la derecha: tres renglones, uno por cada
  // rótulo que escriba el director —quién, dónde, cuándo—. Abajo la muestra, en puntos: dice
  // «fueron muchos» sin inventar cuántos.
  R61: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    slotCard(u, .12, 'montaje', 80, 580, 520, 430, -.014, { dx: -30, dy: 30, len: .62 });
    panel(u, .34, 640, 580, 350, 430, ACC);
    if (easeOut(T(u, .34, .55)) > .5) { rejilla(650, 590, 330, 410, 40); regla(672, 660, 280, 4, '#ffffff55', 16); }
    for (let i = 0; i < 3; i++) {
      const y = 640 + i * 108;
      pop(u, .7 + i * .16, () => icon('dato' + (i + 1), 690, y + 31, 42, i ? C.dim : ACC)
        || disk(690, y + 31, 13, i ? C.dim : ACC), { x: 690, y: y + 31, from: .5, dy: 0, len: .4 });
      chip(i, u, .7 + i * .16, 724, y, 250, i ? C.dim : ACC, C.bg, 62);
    }
    slotCard(u, 1.25, 'detalle', 700, 1060, 250, 220, .026, { dy: 26, len: .5 });
    guia([700, 1010], [790, 1060], ACC + '99', T(u, 1.55, .35));
    panel(u, 1.1, 90, 1070, 560, 380, ACC, { r: 24 });
    const q = easeOut(T(u, 1.35, .9));
    campo(130, 1110, 480, 300, 12, 7, cifraDe(2, 11), ACC, q, u);
    llave(640, 1130, 1390, ACC + 'aa', easeOut(T(u, 1.9, .4)), 30);
    pie(u, 2.3, 540, 1620, 900);
  } },

  // R62 · DOS HIPÓTESIS EN PIE.
  // Las dos columnas miden EXACTAMENTE lo mismo y entran a la vez: ninguna gana, que es la
  // frase. El fiel del centro se queda horizontal y el «?» late. Si una fuese más alta, la
  // plantilla estaría diciendo algo que la voz no dice.
  R62: { col: C.gold, draw(u) {
    costura(u, .3, ACC);
    const px = [90, 560], col = [ACC, ACC];
    for (let i = 0; i < 2; i++) {
      panel(u, .14, px[i], 590, 430, 900, col[i], { r: 30 });
      if (easeOut(T(u, .14, .55)) > .5) rejilla(px[i] + 10, 600, 410, 880, 42);
      slotCard(u, .34, i ? 'otra' : 'una', px[i] + 55, 650, 320, 280, i ? .016 : -.016, { dy: 30, len: .55 });
      const h = easeOut(T(u, .9, .6)) * 300;
      if (h > 4) { box(px[i] + 140, 1290 - h, 150, h, 16, ACC); box(px[i] + 140, 1290 - h, 150, 7, 4, '#ffffffcc'); }
      line([[px[i] + 40, 1290], [px[i] + 390, 1290]], '#ffffff44', 4, [], easeOut(T(u, .9, .4)));
      pepitas(px[i] + 140, 1340, 3, ACC, easeOut(T(u, 1.5, .4)), 26);
      chip(i, u, 1.15 + i * .1, px[i] + 45, 1400, 340, ACC, C.bg);
    }
    line([[540, 1120], [540, 1360]], '#ffffff2a', 3, [12, 14], easeOut(T(u, .7, .5)));
    line([[300, 1120], [780, 1120]], '#ffffff66', 5, [], easeOut(T(u, 1.0, .5)));
    puente(540, 1120, 56, '?', ACC, T(u, 1.35, .5));
    pie(u, 2.3, 540, 1620, 900);
  } },

  // R63 · PROPORCIÓN DESIGUAL.
  // Un campo de ciento veinte puntos y cuatro marcados. No hay ninguna cifra escrita: la
  // proporción se cuenta sola si se quiere, y si no, se ve. La llave lleva de los muchos a los
  // pocos, y la foto de los pocos cuelga de ahí.
  R63: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    slotCard(u, .12, 'muchos', 90, 580, 330, 290, -.018, { dx: -26, dy: 28, len: .55 });
    panel(u, .3, 90, 920, 560, 450, ACC, { r: 26 });
    if (easeOut(T(u, .3, .55)) > .5) rejilla(100, 930, 540, 430, 46);
    campo(130, 960, 480, 370, 12, 10, cifraDe(1, 4), ACC, easeOut(T(u, .6, 1.0)), u);
    llave(660, 960, 1330, ACC + 'bb', easeOut(T(u, 1.5, .45)), 34);
    slotCard(u, 1.65, 'pocos', 740, 1040, 250, 220, .026, { dx: 26, dy: 26, len: .5 });
    escuadras([730, 1030, 1000, 1270], ACC, easeOut(T(u, 2.0, .4)), 44);
    chip(0, u, .95, 90, 890, 380, C.dim, C.bg);
    chip(1, u, 1.95, 700, 1300, 300, ACC);
    pie(u, 2.35, 540, 1560, 900);
  } },

  // R64 · EL MATIZ FINAL.
  // Lo que acabas de decir arriba, y debajo lo que en realidad NO hace. La flecha vuelve sobre
  // sí misma porque es una corrección del propio vídeo, no un paso siguiente. Es el cierre
  // típico del género: «el click sólo avisa», «no te saca antes, te saca de pie».
  R64: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    slotCard(u, .12, 'asunto', 110, 580, 430, 330, -.016, { dx: -28, dy: 28, len: .58 });
    chip(0, u, .5, 580, 640, 400, ACC);
    guia([548, 700], [578, 700], ACC, T(u, .72, .3));
    panel(u, .62, 570, 740, 410, 170, ACC, { r: 22, filo: false });
    if (easeOut(T(u, .62, .55)) > .5) for (let i = 0; i < 2; i++)
      line([[600, 790 + i * 54], [950 - i * 90, 790 + i * 54]], '#ffffff55', 7, [], easeOut(T(u, .8 + i * .12, .4)));
    // La vuelta: sale por la derecha, baja y entra por la izquierda del matiz.
    senal([[960, 960], [1000, 1080], [540, 1130], [300, 1180]], ACC, T(u, 1.2, .7), 6);
    panel(u, 1.5, 90, 1210, 890, 330, C.dim, { r: 28 });
    if (easeOut(T(u, 1.5, .55)) > .5) rejilla(100, 1220, 870, 310, 44);
    slotCard(u, 1.62, 'matiz', 130, 1250, 290, 250, .02, { dy: 26, len: .5 });
    chip(1, u, 1.95, 460, 1340, 420, C.dim, C.bg);
    pie(u, 2.35, 540, 1660, 900);
  } },

  // R65 · EL BLOQUEO.
  // Cuatro eslabones y un tapón en el tercero. Lo que viene detrás se queda apagado, y la
  // flecha se para contra el tapón en vez de atravesarlo. No es un cuello de botella —eso es
  // R33, muchos entrando por uno—: aquí la cadena iba bien y algo se interpuso.
  R65: { col: C.gold, draw(u) {
    costura(u, .3, ACC);
    slotCard(u, .12, 'cadena', 90, 580, 400, 330, -.018, { dx: -28, dy: 28, len: .58 });
    panel(u, .34, 90, 980, 890, 380, ACC, { r: 26 });
    if (easeOut(T(u, .34, .55)) > .5) rejilla(100, 990, 870, 360, 44);
    const xs = [200, 400, 600, 830], corta = 2;
    for (let i = 0; i < 4; i++) {
      const q = easeOut(T(u, .6 + i * .12, .4));
      if (i) line([[xs[i-1] + 46, 1130], [xs[i] - 46, 1130]], i <= corta ? ACC + 'cc' : '#3d4a51',
                  7, [], easeOut(T(u, .68 + i * .12, .35)));
      nodo(xs[i], 1130, 46, ACC, i <= corta, q);
      if (q > .6) icon('paso' + (i + 1), xs[i], 1130, 44, i <= corta ? C.bg : '#8d9aa0');
    }
    // El tapón, encima del tercero.
    const tp = easeOut(T(u, 1.35, .45));
    if (tp > 0) {
      c.save(); c.globalAlpha *= tp;
      box(xs[corta] + 58, 1060, 34, 140, 10, C.dim);
      trama(xs[corta] + 58, 1060, 34, 140, '#ffffff44', 16); c.restore();
      icon('freno', xs[corta] + 75, 1020, 46, C.dim);
    }
    senal([[xs[0], 1250], [xs[corta] + 40, 1250]], ACC, T(u, 1.6, .45), 6);
    slotCard(u, 1.45, 'tapon', 620, 560, 350, 300, .022, { dx: 28, dy: 26, len: .55 });
    escuadras([610, 550, 980, 870], C.dim, easeOut(T(u, 1.9, .4)), 48);
    chip(0, u, .95, 90, 920, 360, ACC);
    chip(1, u, 1.95, 620, 890, 360, C.dim, C.bg);
    pie(u, 2.4, 540, 1480, 900);
  } },

  // R66 · LA ONDA QUE SE PROPAGA.
  // La foto hace de superficie y el frente la cruza de un lado a otro durante la escena. Por
  // donde ya pasó, los puntos están encendidos; por donde no, apagados. El frente avanza con la
  // escena, así que el movimiento ES la frase.
  R66: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    slotCard(u, .12, 'escena', 70, 580, 940, 620, 0, { dy: 40, len: .62, margen: 18 });
    const av = easeOut(T(u, .55, 1.9));
    const x0 = 110, ancho = 860;
    // Los puntos de la superficie: cambian al paso del frente.
    for (let j = 0; j < 4; j++) for (let i = 0; i < 13; i++) {
      const x = x0 + 30 + i * (ancho - 60) / 12, y = 700 + j * 120;
      const pasado = x < x0 + ancho * av;
      disk(x, y, pasado ? 11 : 6, pasado ? ACC : '#6d7c84');
    }
    onda(x0, 890, ancho * av, ACC, easeOut(T(u, .55, .3)), 500);
    panel(u, 1.25, 90, 1250, 890, 300, ACC, { r: 26 });
    if (easeOut(T(u, 1.25, .55)) > .5) rejilla(100, 1260, 870, 280, 42);
    slotCard(u, 1.45, 'detalle', 130, 1290, 250, 220, -.022, { dy: 26, len: .5 });
    guia([390, 1400], [640, 1400], ACC + '99', T(u, 1.8, .4));
    chip(0, u, 1.0, 90, 1180, 380, C.dim, C.bg);
    chip(1, u, 1.95, 600, 1370, 380, ACC);
    pie(u, 2.4, 540, 1660, 900);
  } },

  // R67 · EL INVENTARIO CON FUNCIÓN.
  // El conjunto arriba, y debajo las piezas, cada una con el trabajo que hace. Las guías salen
  // del conjunto, no de un lado, para que se lea «esto está dentro de aquello». Es lo que
  // distingue esta de P05, que enseña componentes pero no qué hace cada uno.
  R67: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    slotCard(u, .12, 'conjunto', 310, 580, 460, 340, 0, { dy: 36, len: .6 });
    escuadras([300, 570, 780, 930], ACC, easeOut(T(u, .85, .45)), 50);
    chip(0, u, .95, 330, 950, 420, ACC);
    panel(u, 1.05, 90, 1090, 890, 470, ACC, { r: 28 });
    if (easeOut(T(u, 1.05, .55)) > .5) rejilla(100, 1100, 870, 450, 44);
    for (let i = 0; i < 2; i++) {
      const x = 140 + i * 420, cx = x + 125, col = i ? C.dim : ACC;
      guia([540, 1030], [cx, 1140], ACC + 'aa', T(u, 1.25 + i * .14, .35));
      pop(u, 1.35 + i * .14, () => {
        box(x, 1150, 250, 220, 24, C.panel, '#ffffff33', 3);
        box(x, 1150, 250, 7, 4, col);
        // Sin icono se queda el marco con su disco: la pieza sigue estando, sin dibujo.
        icon('pieza' + (i + 1), cx, 1262, 116, col, { grosor: 1.6 }) || disk(cx, 1262, 40, null, col, 4);
      }, { x: cx, y: 1260, from: .9, dy: 28, len: .5 });
      chip(i + 1, u, 1.75 + i * .12, x - 5, 1400, 300, col, C.bg);
      pepitas(x + 20, 1500, 3, i ? '#55646c' : ACC, easeOut(T(u, 2.0 + i * .1, .4)), 24);
    }
    pie(u, 2.4, 540, 1660, 900);
  } },

  // R68 · PROBARON VARIAS Y UNA FALLÓ.
  // Tres intentos en fila, dos con su visto y uno con su cruz. El que falla entra el último y
  // su tarjeta queda un poco más baja: la fila se rompe, que es exactamente lo que cuenta.
  R68: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    panel(u, .22, 80, 580, 920, 770, ACC, { r: 30 });
    if (easeOut(T(u, .22, .55)) > .5) rejilla(90, 590, 900, 750, 44);
    const xs = [120, 410, 700], ys = [630, 630, 760], bien = [true, true, false];
    for (let i = 0; i < 3; i++) {
      slotCard(u, .42 + i * .22, 'prueba' + (i + 1), xs[i], ys[i], 260, 300,
               (i - 1) * .02, { dy: 30, len: .55 });
      const q = T(u, .95 + i * .22, .45);
      if (bien[i]) visto(xs[i] + 130, ys[i] + 348, 40, ACC, q);
      else cruz(xs[i] + 130, ys[i] + 348, 40, C.dim, q);
      chip(i, u, 1.25 + i * .14, xs[i] - 5, ys[i] + 408, 270, bien[i] ? ACC : C.dim, C.bg);
    }
    line([[120, 1370], [980, 1370]], '#ffffff2e', 3, [12, 14], easeOut(T(u, 1.9, .5)));
    for (let i = 0; i < 3; i++) pepitas(xs[i] + 90, 1428, bien[i] ? 3 : 1,
      bien[i] ? ACC : '#55646c', easeOut(T(u, 2.0 + i * .08, .35)), 24);
    pie(u, 2.45, 540, 1600, 900);
  } },
};

// ── Interfaz con render.cjs ──────────────────────────────────────────────────────────────────
let config = null, timeline = [], total = 0, rawAssets = {};
window.configure = async cfg => {
  config = cfg;
  const paths = new Set([cfg.background, ...cfg.scenes.flatMap(q => Object.values(q.images || {}))].filter(f => typeof f === 'string' && f));
  rawAssets = {};
  await Promise.all([...paths].map(async f => {
    try { const im = new Image(); im.src = f; await im.decode(); rawAssets[f] = im; } catch (e) { rawAssets[f] = null; }
  }));
  BG = cfg.background ? (rawAssets[cfg.background] || null) : null;
  total = 0;
  timeline = cfg.scenes.map(q => {
    if (!defs[q.id]) throw Error('Plantilla desconocida: ' + q.id);
    if (!q.title || q.title.length !== 2 || !Number.isFinite(q.duration) || q.duration <= 0) throw Error('Campos invalidos: ' + q.id);
    const entry = { ...q, start: total }; total += q.duration; return entry;
  });
  window.filmMeta = { width: W, height: H, fps: cfg.fps || 30, frames: Math.round(total * (cfg.fps || 30)), duration: total, timeline };
  return window.filmMeta;
};
window.renderAt = t => {
  const fps = config.fps || 30;
  t = Math.max(0, Math.min(total - 1 / fps, Number(t) || 0));
  const q = timeline.find(x => t >= x.start && t < x.start + x.duration) || timeline.at(-1);
  SC = q; IMG = {};
  for (const [k, f] of Object.entries(q.images || {})) IMG[k] = /_vacio\.png$/i.test(String(f)) ? null : (rawAssets[f] || null);
  const u = (t - q.start) * DESIGN / q.duration;
  c = main.getContext('2d'); c.resetTransform(); c.globalAlpha = 1;
  ACC = q.accent || defs[q.id].col;
  background(); header(u, q.title, ACC); defs[q.id].draw(u);
  return { template: q.id, time: t };
};
window.ready = Promise.all([document.fonts.load('700 80px Sans'), document.fonts.load('400 92px Editorial')]);
