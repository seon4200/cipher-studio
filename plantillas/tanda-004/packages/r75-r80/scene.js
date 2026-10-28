// CIPHER · tanda 004 · R75-R80 — seis movimientos de guion, con hueco de imagen OPCIONAL.
//
// Ocho de las doce salen de un guion real (el video de Sindrome y la IA, 19 movimientos:
// el catalogo cubria 9). Las otras cuatro, de la rejilla medida sobre 1.388 elecciones.
//
// LOS HUECOS SON OPCIONALES (`required: false`) Y ESO IMPORTA. Con foto la ponen; sin
// foto dibujan lo de siempre, no un marco vacio. Y como `local-catalog.ts:78` solo cuenta
// como `requiredSlots` los `required: true`, siguen estando disponibles en la re-eleccion
// cuando la busqueda vuelve sin nada -- que es el hueco que esta tanda viene a tapar.
//
// Lo demas, por escrito: texto solo en title/labels/caption; ninguna declara `values`;
// las cifras van en el ROTULO y el dibujo las obedece; grises frios neutros; el acento
// manda en todo el dibujo; sin objetos fijos, para que valgan en cualquier tema.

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

// ── UN HUECO QUE NO ROMPE EL DIBUJO SI VIENE VACÍO ───────────────────────────────────────────
//
// `slotCard` —el de r49-r68— pinta una tarjeta de papel gris claro cuando no hay foto. En una
// plantilla de FOTO eso está bien: el marco es la composición. En una de DIAGRAMA es un agujero
// claro que se come la escena entera.
//
// Aquí es al revés, con la misma mecánica que las ranuras de icono: **si hay foto se pone, y si
// no, se dibuja lo de siempre**. Por eso cada llamada lleva su `deSiempre`, que es exactamente la
// geometría que la plantilla pintaba antes de que estos huecos existieran. Una escena sin
// imágenes sale idéntica a la versión aprobada; una con imágenes las coloca donde toca.
//
// Y son `required: false` A PROPÓSITO. `local-catalog.ts:78` cuenta como `requiredSlots` sólo los
// `required: true`, y `candidatasParaReeleccion` reparte por ese número: declarándolos
// obligatorios, estas doce desaparecerían de la re-elección justo cuando NO hay imágenes, que es
// el hueco que esta tanda viene a tapar. Opcionales, `seBuscaImagenFuera` las busca igual
// —mira `imageSlots` entero, no `requiredSlots`— y se rellenan cuando las hay.
function hueco(u, d, key, x, y, w, h, col, deSiempre, o = {}) {
  const im = IMG[key];
  if (!im) { if (deSiempre) deSiempre(); return false; }
  const p = easeOut(T(u, d, o.len ?? .6)); if (p <= 0) return true;
  const q = clamp(u / DESIGN);           // avance de la escena: mueve la foto DENTRO del marco
  const r = o.r ?? 20;
  c.save(); c.globalAlpha *= p;
  const cx = x + w / 2, cy = y + h / 2, s = .94 + .06 * p;
  c.translate(cx, cy + (o.dy ?? 26) * (1 - p)); c.scale(s, s); c.translate(-cx, -cy);
  c.save(); c.beginPath(); c.roundRect(x, y, w, h, r); c.clip();
  c.fillStyle = '#11171b'; c.fillRect(x, y, w, h);
  const D = DERIVA[SC.id + ':' + key] || {};
  const dz = o.zoom ?? D.zoom ?? .05, tx = o.travelX ?? D.travelX ?? 12, ty = o.travelY ?? D.travelY ?? -9;
  const mar = Math.max(Math.abs(tx), Math.abs(ty)) + 6;
  const k = Math.max((w + mar * 2) / im.width, (h + mar * 2) / im.height) * (1 + dz * q);
  c.drawImage(im, x + (w - im.width * k) / 2 + tx * q, y + (h - im.height * k) / 2 + ty * q,
              im.width * k, im.height * k);
  c.restore();
  box(x, y, w, h, r, null, col + 'cc', 3);
  if (o.filo !== false) box(x, y, w, 6, 3, col);
  c.restore();
  return true;
}
// ── Las seis de este paquete ─────────────────────────────────────────────────────────────────
const defs = {

  // R75 · LA LISTA QUE CRECE Y REMATA.
  // Las filas se van sumando, cada una un poco más ancha que la anterior, y la ÚLTIMA se lleva el
  // acento y entra con un golpe más marcado: es el «y es más». El retardo CRECE entre filas, así
  // que el final se nota aunque todas sean iguales de tamaño.
  // Cuántas hay lo dice el director: se cuentan los rótulos que escriba, de tres a cinco.
  R75: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    const vivas = [0, 1, 2, 3, 4].filter(i => lab(i));
    const n = Math.max(3, Math.min(5, vivas.length || 3));
    panel(u, .2, 80, 600, 920, 760, ACC, { r: 30 });
    if (easeOut(T(u, .2, .55)) > .5) rejilla(90, 610, 900, 740, 46);
    const h = 118, separacion = 22, y0 = 650;
    let d = .55;
    for (let i = 0; i < n; i++) {
      const ultima = i === n - 1, w = 540 + i * 78;
      const p = easeOut(T(u, d, ultima ? .42 : .5));
      d += .34 + i * .055;
      if (p <= 0) continue;
      const y = y0 + i * (h + separacion), col = ultima ? ACC : '#6c7a81';
      c.save(); c.globalAlpha *= p;
      c.translate((1 - p) * (ultima ? -34 : -22), 0);
      box(120, y, w * (ultima ? .94 + .06 * p : 1), h, 22, col + (ultima ? '2e' : '1a'), col, ultima ? 4 : 3);
      box(120, y, 8, h, 4, col);
      icon('paso' + (i + 1), 196, y + h / 2, 74, col, { grosor: 1.7 })
        || disk(196, y + h / 2, 26, null, col, 4);
      c.restore();
      chip(i, u, d - .18, 256, y + 26, w - 170, col, C.bg);
      if (ultima) pepitas(150, y + h + 40, 3, ACC, easeOut(T(u, d + .1, .35)), 24);
    }
    // Bajo la lista, la escena. Vacío no se dibuja: las filas ya se sostienen solas.
    hueco(u, 2.45, 'escena', 170, 1356, 740, 162, ACC, null, { r: 22 });
    pie(u, 2.82, 540, 1632, 900);
  } },

  // R76 · VARIOS DE LO MISMO, CON ICONO.
  // De tres a seis teselas del mismo rango, cada una con su icono y su rótulo, sin que ninguna
  // destaque. El NÚMERO LO DECIDE EL DIRECTOR: se cuentan los rótulos que escriba. Fijarlo en
  // tres habría dejado fuera la escena del vídeo que enumera cinco cosas.
  // Entran en DOS OLEADAS: todas a la vez se lee como un bloque, y una a una alarga demasiado.
  // Ni R05/R13/R16 (tres, y con foto) ni R67 (piezas DENTRO de algo) sirven para esto.
  R76: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    const vivas = [0, 1, 2, 3, 4, 5].filter(i => lab(i));
    const n = Math.max(3, Math.min(6, vivas.length || 4));
    const cols = n <= 4 ? 2 : 3, filas = Math.ceil(n / cols);
    const w = cols === 2 ? 400 : 272, h = filas >= 3 ? 236 : 300;
    const gx = 22, gy = 24;
    const ancho = cols * w + (cols - 1) * gx, x0 = 540 - ancho / 2;
    const altura = filas * h + (filas - 1) * gy, y0 = 1010 - altura / 2;
    panel(u, .2, x0 - 30, y0 - 30, ancho + 60, altura + 60, ACC, { r: 30 });
    for (let k = 0; k < n; k++) {
      const i = k % cols, j = Math.floor(k / cols);
      // La última fila se CENTRA cuando no va llena: con cinco en dos filas de tres, dejarla a
      // la izquierda abre un hueco que se lee como que falta algo.
      const enFila = Math.min(cols, n - j * cols);
      const x = x0 + (cols - enFila) * (w + gx) / 2 + i * (w + gx), y = y0 + j * (h + gy);
      const p = easeOut(T(u, .6 + (k % 2) * .34, .55));
      if (p <= 0) continue;
      c.save(); c.globalAlpha *= p;
      c.translate(0, (1 - p) * 26);
      box(x, y, w, h, 22, ACC + '14', '#ffffff2e', 3);
      box(x, y, w, 7, 4, ACC + 'cc');
      // LAS DOS PRIMERAS TESELAS ADMITEN FOTO. Sólo dos: con foto en todas, una enumeración de
      // seis se vuelve un muro de imágenes y deja de leerse como una lista. Sin foto, su icono.
      const conFoto = k < 2 && hueco(u, .7 + k * .3, 'foto' + (k + 1),
        x + 14, y + 18, w - 28, h * .5, ACC, null, { r: 14, filo: false });
      if (!conFoto) icon('cosa' + (k + 1), x + w / 2, y + h * .4, h * .42, ACC, { grosor: 1.7 })
        || disk(x + w / 2, y + h * .4, h * .15, null, ACC, 4);
      c.restore();
      chip(k, u, 1.1 + k * .1, x + 10, y + h - 86, w - 20, ACC, C.bg);
    }
    const b = T(u, 2.1, .7);
    if (b > 0 && b < 1) {
      c.save(); c.beginPath(); c.roundRect(x0, y0, ancho, altura, 22); c.clip();
      line([[x0 + ancho * b, y0], [x0 + ancho * b, y0 + altura]], ACC + '2a', 22);
      c.restore();
    }
    pie(u, 2.7, 540, 1660, 900);
  } },

  // R77 · CERRAR VOLVIENDO A LA APERTURA.
  // La frase del principio, reducida y enmarcada arriba; debajo la confirmación en grande. El
  // arco sube de la segunda a la primera y, al llegar, la de arriba se ENCIENDE: eso es darle la
  // razón. El arco se dibuja una sola vez, de abajo arriba, nunca al revés.
  // R64 cierra CORRIGIENDO lo dicho; esto cierra CONFIRMÁNDOLO, y es el cierre de bucle del
  // género: se abre con una frase y se vuelve a ella.
  R77: { col: C.gold, draw(u) {
    costura(u, .3, ACC);
    const llega = easeOut(T(u, 1.75, .6));
    pop(u, .4, () => {
      box(150, 660, 780, 210, 26, C.panel, llega > .5 ? ACC + 'aa' : '#ffffff2a', 3);
      if (llega > .5) box(150, 660, 780, 6, 3, ACC);
    }, { x: 540, y: 765, from: .95, dy: 22, len: .5 });
    const a = easeOut(T(u, .58, .5));
    if (a > 0) {
      c.save(); c.globalAlpha *= a * (llega > .5 ? 1 : .62);
      write(lab(0), 540, 782, 46, llega > .5 ? C.white : '#8d9aa0',
        { w: 400, fam: 'Editorial', align: 'center', max: 700, min: 26 });
      c.restore();
    }
    const p = easeOut(T(u, 1.0, .7));
    if (p > 0) {
      c.save(); c.globalAlpha *= p;
      write(lab(1) || '', 540, 1240 - 12 * (1 - p), 104, C.white,
        { w: 400, fam: 'Editorial', align: 'center', max: 820, min: 48 });
      c.restore();
    }
    // El arco sube de la confirmación a la frase de apertura, y sólo en ese sentido.
    senal([[948, 1160], [948, 960], [700, 886]], ACC, easeOut(T(u, 1.5, .62)), 6);
    if (llega > .3) escuadras([150, 660, 930, 870], ACC, easeOut(T(u, 1.9, .4)), 44);
    line([[380, 1310], [700, 1310]], ACC, 6, [], easeOut(T(u, 2.25, .5)));
    // Bajo la confirmación, la escena. Vacío no se dibuja: el cierre es de palabra, no de imagen.
    hueco(u, 2.4, 'escena', 200, 1368, 680, 176, ACC, null, { r: 22 });
    pie(u, 2.8, 540, 1648, 900);
  } },

  // R78 · RASGO POR RASGO.
  // Dos columnas con cabecera y de tres a cinco filas de rasgos. Las marcas LLENAS van siempre en
  // la columna de la izquierda y las HUECAS en la derecha: el motor no puede saber quién cumple
  // qué —eso sería inventar datos—, así que la plantilla sirve el caso que de verdad se dice en
  // voz alta, «esto sí, aquello no». El director escribe las dos cabeceras y los rasgos.
  // R03 y R17 dicen que dos cosas son distintas; ninguna dice EN QUÉ.
  R78: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    const rasgos = [2, 3, 4, 5, 6].filter(i => lab(i));
    const n = Math.max(3, Math.min(5, rasgos.length || 4));
    panel(u, .2, 80, 600, 920, 820, ACC, { r: 30 });
    const xA = 596, xB = 848, y0 = 800, paso = Math.min(126, 560 / n);
    // LAS CABECERAS LLEVAN FOTO: es donde una comparación la pide, en quién es cada lado. Vacías,
    // su icono, que es como se veía antes.
    hueco(u, .5, 'ladoA', 548, 614, 96, 96, ACC,
      () => icon('ladoA', 596, 662, 54, ACC, { grosor: 1.7 }), { r: 16, filo: false });
    hueco(u, .62, 'ladoB', 800, 614, 96, 96, '#8d9aa0',
      () => icon('ladoB', 848, 662, 54, '#8d9aa0', { grosor: 1.7 }), { r: 16, filo: false });
    chip(0, u, .74, 446, 724, 300, ACC, C.bg);
    chip(1, u, .86, 724, 724, 250, '#56646b', C.bg);
    line([[722, 610], [722, y0 + paso * n - 40]], '#ffffff22', 3, [], easeOut(T(u, .95, .5)));
    for (let k = 0; k < n; k++) {
      const y = y0 + k * paso + 20;
      const p = easeOut(T(u, .9 + k * .26, .45));
      if (p <= 0) continue;
      c.save(); c.globalAlpha *= p;
      write(lab(k + 2), 124, y + 12, 40, '#c3ced4', { w: 500, max: 380, min: 22 });
      line([[124, y + 34], [124 + 356 * p, y + 34]], '#ffffff18', 2);
      c.restore();
      const q = easeOut(T(u, 1.05 + k * .26, .4));
      disk(xA, y, 26 * q, ACC, ACC, 4);
      disk(xB, y, 26, null, '#6c7a81', 4);
    }
    const gana = easeOut(T(u, 1.05 + n * .26 + .2, .5));
    if (gana > .05) {
      c.save(); c.globalAlpha *= gana;
      box(xA - 76, y0 - 60, 152, paso * n + 10, 20, ACC + '18', ACC, 3);
      c.restore();
    }
    pie(u, 2.72, 540, 1640, 900);
  } },

  // R79 · ANTES Y DESPUÉS DIBUJADO.
  // El mismo esquema dos veces: a la izquierda tres piezas sueltas y descolocadas, a la derecha
  // las mismas tres encajadas en una. La flecha barre de izquierda a derecha y, al pasar, el lado
  // derecho adopta su estado y el izquierdo baja a gris.
  // R50 hace esto pero EXIGE DOS FOTOGRAFÍAS. Sin ellas, estas escenas acaban en una plantilla de
  // otra función — que es el fallo medido: 79 % de las sustituciones cambian de significado.
  R79: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    const barre = easeOut(T(u, 1.25, .8));
    panel(u, .2, 80, 620, 420, 620, '#6c7a81', { r: 28 });
    panel(u, .34, 580, 620, 420, 620, ACC, { r: 28 });
    const sueltas = [[196, 790, -.22], [330, 900, .3], [236, 1030, .12]];
    // EL LADO DE ANTES SE APAGA POCO. Bajándolo a la mitad las piezas sueltas desaparecían y la
    // comparación se quedaba coja: hay que seguir viendo de dónde se viene.
    // AQUÍ EL HUECO ES LA PLANTILLA. Un antes y un después piden fotografía más que ninguna otra
    // de la tanda, y por eso lleva los dos. Vacíos, quedan las piezas sueltas y las encajadas, que
    // es como se veía antes — y así sigue sirviendo cuando no hay foto de ninguno de los dos
    // estados, que es justo lo que R50 no puede hacer.
    hueco(u, .62, 'antes', 112, 700, 356, 440, '#93a0a7', () => {
      const a = easeOut(T(u, .6, .55)); if (a <= 0) return;
      c.save(); c.globalAlpha *= a * (1 - .22 * barre);
      for (let i = 0; i < 3; i++) {
        const [x, y, r] = sueltas[i];
        const col = barre > .5 ? '#93a0a7' : '#c3ced4';
        c.save(); c.translate(x, y); c.rotate(r);
        box(-72, -46, 144, 92, 16, '#5a6a7233', col, 3);
        icon('antes', 0, 0, 54, col, { grosor: 1.8 }) || disk(0, 0, 19, null, col, 4);
        c.restore();
      }
      c.restore();
    }, { r: 20, filo: false, travelX: -11, travelY: 8 });
    hueco(u, 1.5, 'despues', 612, 700, 356, 440, ACC, () => {
      const b = easeOut(T(u, 1.5, .7)); if (b <= 0) return;
      c.save(); c.globalAlpha *= b;
      for (let i = 0; i < 3; i++) {
        const y = 800 + i * 110;
        box(668, y, 244, 96, 16, ACC + '24', ACC, 3);
        icon('despues', 790, y + 48, 54, ACC, { grosor: 1.7 });
      }
      escuadras([660, 792, 920, 1114], ACC, easeOut(T(u, 2.0, .45)), 44);
      c.restore();
    }, { r: 20, travelX: 12, travelY: -9 });
    senal([[508, 920], [572, 920]], ACC, easeOut(T(u, 1.2, .45)), 8);
    const s = T(u, 1.2, .9);
    if (s > 0 && s < 1) {
      c.save(); c.globalAlpha *= .5;
      line([[90 + 900 * s, 630], [90 + 900 * s, 1230]], '#ffffff2a', 18);
      c.restore();
    }
    chip(0, u, 2.2, 110, 1290, 360, '#56646b', C.bg);
    chip(1, u, 2.34, 610, 1290, 360, ACC, C.bg);
    pie(u, 2.68, 540, 1620, 900);
  } },

  // R80 · EL RECHAZO QUE LO ORIGINA TODO.
  // Uno se acerca y el otro le cierra la puerta, y de ese portazo sale todo lo que viene después.
  // La flecha va, CHOCA contra la barrera y REBOTA — el rebote es el movimiento que cuenta la
  // historia—, la barrera destella, y de ahí cae una línea hacia abajo: la consecuencia.
  //
  // Sustituye a una plantilla de proporción que se propuso aquí y no se sostenía: `cantidad` es
  // la función MENOS usada del catálogo (16 de 1.388 escenas, 1,2 %) y los guiones de este género
  // a menudo no dicen ni una cifra —el vídeo del que salió esta tanda no tiene ninguna—, así que
  // su mecanismo se quedaba sin nada de lo que tirar.
  //
  // No es R65 (una cadena que funcionaba y se detiene) ni R33 (muchos entrando por un sitio):
  // aquí hay DOS PARTES y una negativa, y la negativa es el origen, no el final.
  R80: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    const choca = easeOut(T(u, 1.15, .42)), rebota = easeOut(T(u, 1.5, .55));
    // El que pide
    pop(u, .45, () => {
      box(110, 740, 300, 320, 26, C.panel, '#ffffff44', 3);
      box(110, 740, 300, 7, 4, '#8d9aa0');
    }, { x: 260, y: 900, from: .93, dy: 26, len: .55 });
    // Las dos partes admiten cara: un rechazo entre dos se entiende mejor con quién es cada uno.
    hueco(u, .6, 'pide', 128, 760, 264, 224, '#c3ced4', () => {
      const a = easeOut(T(u, .62, .5)); if (a <= 0) return;
      c.save(); c.globalAlpha *= a;
      icon('pide', 260, 880, 104, '#c3ced4', { grosor: 1.7 }) || disk(260, 880, 36, null, '#c3ced4', 4);
      c.restore();
    }, { r: 18, filo: false, travelX: 10, travelY: -8 });
    chip(0, u, 1.0, 120, 1086, 280, '#56646b', C.bg);
    // El que rechaza
    pop(u, .8, () => {
      box(668, 700, 302, 400, 26, C.panel2, ACC + '88', 3);
      box(668, 700, 302, 7, 4, ACC);
    }, { x: 819, y: 900, from: .93, dy: 26, len: .55 });
    hueco(u, .92, 'rechaza', 686, 720, 266, 244, ACC, () => {
      const b = easeOut(T(u, .95, .5)); if (b <= 0) return;
      c.save(); c.globalAlpha *= b;
      icon('rechaza', 819, 860, 110, ACC, { grosor: 1.7 }) || disk(819, 860, 38, null, ACC, 4);
      c.restore();
    }, { r: 18, travelX: -10, travelY: -8 });
    // LA BARRERA, y el destello justo al chocar.
    const d = easeOut(T(u, .95, .45));
    if (d > 0) line([[628, 720 - 20 * (1 - d)], [628, 1080 + 20 * (1 - d)]], ACC, 9, [], d);
    const flash = easeOut(T(u, 1.15, .14)) * (1 - easeOut(T(u, 1.34, .3)));
    if (flash > .03) { c.save(); c.globalAlpha *= flash; line([[628, 700], [628, 1100]], C.white, 16); c.restore(); }
    cruz(628, 900, 42, ACC, easeOut(T(u, 1.28, .4)));
    // LA FLECHA QUE VA Y REBOTA. Va hasta la barrera, y al chocar vuelve: ese retroceso es el
    // rechazo dicho sin una palabra.
    if (choca > 0 && rebota < .02) senal([[422, 900], [422 + 190 * choca, 900]], '#c3ced4', 1, 7);
    if (rebota > .02) senal([[608, 900], [608 - 160 * rebota, 900]], ACC, 1, 7);
    chip(1, u, 1.75, 672, 1126, 296, ACC, C.bg);
    // Y DE AHÍ SALE LO QUE VIENE DESPUÉS: la línea cae de la barrera hacia la consecuencia.
    guia([628, 1108], [628, 1300], ACC + 'aa', easeOut(T(u, 2.0, .55)));
    chip(2, u, 2.25, 300, 1330, 480, ACC, C.bg);
    pepitas(430, 1452, 3, ACC, easeOut(T(u, 2.5, .4)), 26);
    pie(u, 2.72, 540, 1600, 900);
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
