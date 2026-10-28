// CIPHER · tanda 004 · R69-R74 — seis movimientos de guion, con hueco de imagen.
//
// Ocho de las doce salen de un guion real (el video de Sindrome y la IA, 19 movimientos:
// el catalogo cubria 9). Las otras cuatro, de la rejilla medida sobre 1.388 elecciones.
//
// LOS HUECOS VAN `required: true` POR DECISION DE JOHN (27-10-2026), avisado del efecto:
// `local-catalog.ts:78` cuenta como `requiredSlots` solo los obligatorios, asi que estas
// doce NO estaran disponibles en la re-eleccion cuando la busqueda vuelva vacia.
// Aun asi, CADA HUECO SE SOSTIENE VACIO: con foto la pone, sin foto dibuja lo de siempre
// -- no un marco hueco --, que es la mecanica de las ranuras de icono, no la de slotCard.
//
// Lo demas: texto solo en title/labels/caption; ninguna declara `values`; las cifras van
// en el ROTULO y el dibujo las obedece; grises frios neutros; el acento manda el dibujo.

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

  // R69 · LA CITA QUE AVANZA.
  // La frase citada entera, revelándose línea a línea, con la última encendida y las anteriores
  // en penumbra. La barra de acento a la izquierda marca cuál está viva. Las comillas son un
  // SIGNO, no texto de ejemplo. Al pie, quién lo dijo.
  // No es P35: aquello es un documento con fotografía; esto es una frase dicha.
  R69: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    panel(u, .22, 90, 600, 900, 790, ACC, { r: 30 });
    if (easeOut(T(u, .22, .55)) > .5) rejilla(100, 610, 880, 770, 46);
    pop(u, .4, () => write('“', 172, 800, 190, ACC + '66', { w: 400, fam: 'Editorial', max: 220 }),
      { x: 190, y: 760, from: .82, dy: 18, len: .5 });
    // LA ÚLTIMA LÍNEA VIVA NO SE APAGA. Se apaga una línea cuando entra la SIGUIENTE, y la
    // última no tiene siguiente: sin esta excepción se apagaban las cuatro y no quedaba ninguna
    // encendida, que es justo lo que la plantilla tiene que enseñar.
    const cuantas = [0, 1, 2, 3].filter(i => lab(i)).length;
    let fila = 0;
    for (let i = 0; i < 4; i++) {
      const s = lab(i); if (!s) continue;
      const ultima = fila === cuantas - 1;
      const d = .62 + fila * .4, p = easeOut(T(u, d, .5)), sig = easeOut(T(u, d + .4, .5));
      const viva = ultima || sig <= .4;
      const y = 880 + fila * 124;
      if (p > 0) {
        c.save(); c.globalAlpha *= p;
        write(s, 206, y - 14 * (1 - p), 56, viva ? C.white : '#73818a', { w: viva ? 600 : 500, max: 690, min: 28 });
        c.restore();
        if (viva) line([[170, y - 46], [170, y + 14]], ACC, 7, [], p);
      }
      fila++;
    }
    line([[206, 1442], [206 + 190 * easeOut(T(u, 2.2, .5)), 1442]], ACC + 'aa', 4);
    // El hueco es el retrato de quien lo dijo. Vacío, queda el icono de siempre.
    hueco(u, 2.28, 'autor', 198, 1468, 128, 128, ACC,
      () => { icon('voz', 262, 1532, 72, ACC, { grosor: 1.7 }) || disk(262, 1532, 26, null, ACC, 4); },
      { r: 18, filo: false });
    chip(4, u, 2.4, 352, 1498, 420, ACC, C.bg);
    pie(u, 2.7, 540, 1680, 900);
  } },

  // R70 · EL REMATE DE LA CITA.
  // La última parte sola, grande y centrada, porque es el golpe. Arriba la cita previa reducida
  // y tenue, que se apaga un poco más cuando entra el remate. Entra con pausa y SIN rebote: un
  // rebote le quitaría el peso. Va siempre con R69 — el tope de repetición es 2, así que una
  // cita de cuatro trozos no cabe en una sola plantilla.
  R70: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    const a = easeOut(T(u, .35, .5)), baja = easeOut(T(u, 1.15, .6));
    if (a > 0) {
      c.save(); c.globalAlpha *= a * (1 - .28 * baja);
      write(lab(0), 540, 700, 44, '#a9b5bb', { w: 400, fam: 'Editorial', align: 'center', max: 820, min: 24 });
      c.restore();
    }
    line([[300, 764], [780, 764]], '#ffffff33', 3, [], easeOut(T(u, .55, .5)));
    // Las comillas van FUERA del ancho del remate (máximo 660, o sea de 210 a 870): puestas más
    // adentro se montaban encima de la última palabra.
    const b = easeOut(T(u, 1.0, .6));
    if (b > 0) {
      c.save(); c.globalAlpha *= b * .45;
      write('“', 118, 1062, 200, ACC, { w: 400, fam: 'Editorial', max: 220 });
      write('”', 898, 1248, 200, ACC, { w: 400, fam: 'Editorial', max: 220 });
      c.restore();
    }
    const p = easeOut(T(u, 1.2, .8));
    if (p > 0) {
      c.save(); c.globalAlpha *= p;
      write(lab(1), 540, 1130 - 10 * (1 - p), 130, C.white,
        { w: 400, fam: 'Editorial', align: 'center', max: 660, min: 52 });
      c.restore();
    }
    line([[345, 1218], [735, 1218]], ACC, 6, [], easeOut(T(u, 1.95, .55)));
    // Bajo el remate, la escena. Vacío, quedan las tres pepitas y el remate se sostiene solo:
    // es lo que esta plantilla necesita, aire y tamaño.
    hueco(u, 2.1, 'escena', 230, 1296, 620, 232, ACC,
      () => pepitas(466, 1320, 3, ACC, easeOut(T(u, 2.3, .4)), 26), { r: 24 });
    pie(u, 2.6, 540, 1640, 900);
  } },

  // R71 · SUBIR A TODOS BORRA LA DIFERENCIA.
  // Cuatro bajos y dos altos. Los bajos CRECEN hasta la altura de los altos, y al igualarse los
  // altos pierden el acento: ya no destacan. La línea punteada que marcaba la diferencia, y la
  // llave que la medía, se desvanecen al cerrarse el hueco.
  // No es R44 (dos fuerzas opuestas) ni R63 (una proporción): aquí nadie pierde, todos suben.
  R71: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    panel(u, .2, 80, 600, 920, 800, ACC, { r: 30 });
    if (easeOut(T(u, .2, .55)) > .5) rejilla(90, 610, 900, 780, 46);
    // La escena de la que se habla, en banda, por encima de las columnas. Sin foto no se dibuja
    // nada: las columnas ya cuentan la historia solas.
    hueco(u, .34, 'escena', 100, 614, 880, 148, ACC, null, { r: 22 });
    const base = 1330, bajo = 290, alto = 540;
    const sube = easeOut(T(u, 1.3, .85)), apaga = easeOut(T(u, 2.0, .55));
    const xs = [162, 298, 434, 570, 706, 842], esAlto = [0, 0, 0, 0, 1, 1];
    for (let i = 0; i < 6; i++) {
      const p = easeOut(T(u, .5 + i * .09, .5)); if (p <= 0) continue;
      const h = esAlto[i] ? alto : bajo + (alto - bajo) * sube;
      const col = esAlto[i] ? (apaga > .5 ? '#6c7a81' : ACC) : (sube > .55 ? ACC : '#56646b');
      c.save(); c.globalAlpha *= p;
      box(xs[i] - 42, base - h * p, 84, h * p, 14, col + '26', col, 3);
      icon('sujeto', xs[i], base - h * p - 46, 54, col, { grosor: 1.8 })
        || disk(xs[i], base - h * p - 46, 19, null, col, 4);
      c.restore();
    }
    line([[110, base], [970, base]], '#ffffff4d', 4);
    const d = easeOut(T(u, 1.0, .5)) * (1 - sube);
    if (d > .03) {
      c.save(); c.globalAlpha *= d;
      line([[120, base - alto], [950, base - alto]], ACC + 'aa', 3, [12, 14]);
      llave(968, base - alto, base - bajo, ACC, 1, -28);
      c.restore();
    }
    chip(0, u, 2.15, 130, 1400, 350, '#56646b', C.bg);
    chip(1, u, 2.35, 600, 1400, 350, ACC, C.bg);
    pie(u, 2.65, 540, 1610, 900);
  } },

  // R72 · LO QUE DESTACABA SE VUELVE EL SUELO.
  // Dos niveles rotulados. El de arriba BAJA hasta el de abajo y se queda ahí: lo excepcional
  // pasa a ser el punto de partida. Aterriza sin rebote y suelta un destello corto, porque el
  // golpe es el mensaje. La regla de la izquierda da la escala sin escribir ni una cifra.
  // No es R37: allí se cede una prioridad por otra; aquí un nivel entero se hunde.
  R72: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    panel(u, .2, 100, 620, 880, 780, ACC, { r: 30 });
    if (easeOut(T(u, .2, .55)) > .5) trama(110, 630, 860, 760, '#ffffff12', 30);
    regla(152, 700, 620, 6, '#ffffff70', 28);
    const yTecho = 772, ySuelo = 1232, cae = easeOut(T(u, 1.25, .95));
    const y = yTecho + (ySuelo - 16 - yTecho) * cae;
    line([[210, ySuelo], [940, ySuelo]], '#ffffff66', 5, [], easeOut(T(u, .5, .5)));
    // EL FANTASMA DE DONDE ESTABA. Sin él, cuando la caída termina el panel se ve vacío y no se
    // entiende qué ha pasado: hace falta ver el nivel que se abandonó.
    const g = easeOut(T(u, .8, .5)) * cae;
    if (g > .03) {
      c.save(); c.globalAlpha *= g * .85;
      line([[210, yTecho], [940, yTecho]], ACC + '77', 3, [13, 15]);
      c.restore();
    }
    const p = easeOut(T(u, .8, .5));
    if (p > 0) {
      line([[210, y], [210 + 730 * p, y]], ACC, 8);
      disk(210 + 730 * p, y, 11, ACC);
      // El asunto viaja con el nivel que cae. Sin icono queda sólo el punto, como antes.
      icon('sujeto', 210 + 730 * p, y - 52, 58, ACC, { grosor: 1.8 });
    }
    const f = easeOut(T(u, 2.25, .22)) * (1 - easeOut(T(u, 2.5, .35)));
    if (f > .03) { c.save(); c.globalAlpha *= f; line([[210, y], [940, y]], C.white, 12); c.restore(); }
    guia([978, yTecho], [978, y], ACC + '99', easeOut(T(u, 1.25, .8)));
    chip(0, u, 1.0, 230, yTecho - 96, 420, ACC, C.bg);
    chip(1, u, 2.4, 230, ySuelo + 48, 420, '#56646b', C.bg);
    // Debajo del suelo nuevo, aquello de lo que se habla. Vacío no se dibuja: la caída basta.
    hueco(u, 2.55, 'asunto', 170, 1358, 740, 168, ACC, null, { r: 22 });
    pie(u, 2.86, 540, 1640, 900);
  } },

  // R73 · LA CONCESIÓN ANTES DEL GIRO.
  // Se concede el lado bueno —pequeño, cerrado, con su visto— y la frase gira hacia el pero, que
  // entra mayor y abierto y empuja un poco al primero sin taparlo. El giro lo dice una FLECHA,
  // no la palabra «pero»: un texto que Cipher no escribe saldría con las palabras del ejemplo.
  // No es R29: allí hay una regla con su excepción; aquí no hay regla, hay una cesión retórica.
  R73: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    const empuja = easeOut(T(u, 1.4, .6)) * 16;
    c.save(); c.translate(-empuja, 0);
    pop(u, .45, () => {
      box(122, 764, 326, 300, 26, C.panel, '#ffffff55', 3);
      box(122, 764, 326, 7, 4, '#8d9aa0');
    }, { x: 285, y: 914, from: .93, dy: 26, len: .55 });
    // El hueco de lo que se concede. Vacío, su icono de siempre.
    hueco(u, .58, 'concedido', 142, 784, 286, 186, '#8d9aa0', () => {
      const q = easeOut(T(u, .62, .5));
      if (q <= 0) return;
      c.save(); c.globalAlpha *= q;
      icon('concedido', 285, 876, 94, '#8d9aa0', { grosor: 1.7 })
        || disk(285, 876, 33, null, '#8d9aa0', 4);
      c.restore();
    }, { r: 18, filo: false });
    visto(285, 1004, 33, '#8d9aa0', easeOut(T(u, 1.0, .45)));
    c.restore();
    chip(0, u, 1.2, 134, 1094, 300, '#56646b', C.bg);
    panel(u, 1.4, 524, 698, 440, 430, ACC, { r: 30 });
    if (easeOut(T(u, 1.4, .55)) > .5) rejilla(534, 708, 420, 410, 44);
    // El hueco del giro. Es mayor que el de la concesión: el peso tiene que verse también aquí.
    hueco(u, 1.56, 'giro', 550, 722, 388, 212, ACC, () => {
      const r = easeOut(T(u, 1.62, .5));
      if (r <= 0) return;
      c.save(); c.globalAlpha *= r;
      icon('giro', 744, 862, 132, ACC, { grosor: 1.6 }) || disk(744, 862, 46, null, ACC, 5);
      c.restore();
    }, { r: 20 });
    // El giro pesa más, y eso tiene que verse: tres reglas bajo el icono le dan cuerpo al bloque
    // grande. Sin ellas el panel queda vacío y los dos lados parecen pesar igual.
    for (let k = 0; k < 3; k++) {
      const q = easeOut(T(u, 1.74 + k * .1, .4));
      line([[586 + k * 18, 978 + k * 34], [900 - k * 18, 978 + k * 34]], ACC + (k ? '66' : 'cc'), k ? 4 : 6, [], q);
    }
    escuadras([534, 708, 954, 1118], ACC, easeOut(T(u, 2.0, .45)), 46);
    chip(1, u, 1.9, 544, 1158, 400, ACC, C.bg);
    senal([[462, 912], [494, 912], [494, 986], [534, 986]], ACC, easeOut(T(u, 2.15, .5)), 6);
    pie(u, 2.6, 540, 1620, 900);
  } },

  // R74 · TODOS IGUALES.
  // Doce teselas idénticas: el mismo gris, el mismo contorno, el mismo icono, y NINGUNA con el
  // acento. Entran TODAS A LA VEZ, no escalonadas, porque la simultaneidad es el mensaje; un
  // escalonado haría que la última pareciese la importante. El barrido las recorre sin destacar
  // a ninguna. Las teselas llevan el acento a muy baja opacidad para que siga siendo
  // recoloreable, pero igual en las doce.
  // Es lo CONTRARIO de R56, que cuelga la que se sale de la norma.
  R74: { col: C.gold, draw(u) {
    costura(u, .3, ACC);
    panel(u, .2, 80, 600, 920, 756, '#6c7a81', { r: 30, filo: false });
    // La escena en banda arriba. Las teselas bajan a TRES filas para dejarle sitio; nueve siguen
    // diciendo «todas iguales» igual de bien que doce, y sin foto la banda no se dibuja.
    hueco(u, .34, 'escena', 100, 612, 880, 156, ACC, null, { r: 22 });
    const cols = 3, filas = 3, w = 272, h = 148, x0 = 112, y0 = 792;
    const ancho = cols * (w + 18) - 18, altura = filas * (h + 16) - 16;
    const p = easeOut(T(u, .62, .6));
    if (p > 0) {
      c.save(); c.globalAlpha *= p;
      for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
        const x = x0 + i * (w + 18), y = y0 + j * (h + 16);
        box(x, y, w, h, 20, ACC + '1c', '#ffffff2a', 3);
        icon('repetido', x + w / 2, y + h / 2, 82, '#8d9aa0', { grosor: 1.7 })
          || disk(x + w / 2, y + h / 2, 29, null, '#8d9aa0', 4);
      }
      c.restore();
    }
    const b = T(u, 1.5, 1.15);
    if (b > 0 && b < 1) {
      c.save(); c.beginPath(); c.roundRect(x0, y0, ancho, altura, 20); c.clip();
      line([[x0, y0 + altura * b], [x0 + ancho, y0 + altura * b]], '#ffffff1e', 26);
      c.restore();
    }
    // LOS RÓTULOS VAN APILADOS, no en fila. En fila, tres de ellos no caben en 920 px: `chip`
    // crece hasta caber el texto y los tres se montaban unos sobre otros y salían cortados.
    for (let i = 0; i < 3; i++) chip(i, u, 2.2 + i * .12, 190, 1296 + i * 76, 700, '#56646b', C.bg);
    pie(u, 2.75, 540, 1596, 900);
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
