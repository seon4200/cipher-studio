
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


// ── Vocabulario nuevo de la tanda 005 ────────────────────────────────────────────────────────
//
// Siete piezas que las veinte necesitan y que ninguna tanda anterior tenía. Todas siguen la
// misma regla de estilo que el resto: volumen por contorno y relleno translúcido, NUNCA por
// sombra proyectada.

// Marco de pantalla. Es GEOMETRÍA, no un móvil dibujado: un aparato concreto ataría la
// plantilla a un tema. La muesca de arriba basta para que se lea como pantalla.
function marco(x, y, w, h, col, p = 1, r = 34) {
  if (p <= 0) return;
  const s = .94 + .06 * p;
  c.save(); c.globalAlpha *= p;
  const cx = x + w / 2, cy = y + h / 2;
  c.translate(cx, cy); c.scale(s, s); c.translate(-cx, -cy);
  box(x, y, w, h, r, '#10161a', col + 'cc', 4);
  box(x + w / 2 - 58, y + 16, 116, 12, 6, col + '66');
  c.restore();
}

// Anilla de contacto: donde el dedo toca. Late, para que se vea sin buscarla.
function anilla(x, y, r, col, p = 1, t = 0) {
  if (p <= 0) return;
  const late = 1 + .14 * Math.sin(t * 3.1);
  disk(x, y, r * 1.55 * p * late, col + '26');
  disk(x, y, r * p, null, col, 5);
  disk(x, y, r * .3 * p, col);
}

// Malla de puntos con una fila y una columna encendidas, y el cruce marcado. El cruce es lo
// único que crece: lo demás sólo cambia de color.
function malla(x, y, w, h, cols, filas, ci, cj, col, p = 1, t = 0) {
  const px = w / cols, py = h / filas;
  const enc = easeOut(clamp((p - .35) * 2.2));
  for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
    const q = clamp((p - ((i + j) / (cols + filas - 2)) * .45) * 3.2);
    if (q <= 0) continue;
    const cx = x + px * (i + .5), cy = y + py * (j + .5);
    const enFila = j === cj, enCol = i === ci, cruce = enFila && enCol;
    if (cruce) { anilla(cx, cy, 26 * q, col, enc, t); continue; }
    disk(cx, cy, (enFila || enCol ? 9 : 5) * q, (enFila || enCol) ? col + (enc > .4 ? 'bb' : '55') : '#4e5c64');
  }
  if (enc > .1) {
    c.save(); c.globalAlpha *= enc * .55;
    line([[x, y + py * (cj + .5)], [x + w, y + py * (cj + .5)]], col, 3, [10, 12]);
    line([[x + px * (ci + .5), y], [x + px * (ci + .5), y + h]], col, 3, [10, 12]);
    c.restore();
  }
}

// Retícula de teselas iguales donde CASI TODAS llevan la marca. Es lo contrario de `campo`:
// allí unos pocos destacan entre muchos; aquí lo raro es el que NO la lleva.
function teselas(x, y, w, h, cols, filas, sinMarca, col, p = 1) {
  const px = w / cols, py = h / filas, n = cols * filas;
  const hueca = new Set();
  let z = 17;
  for (let k = 0; k < Math.max(0, Math.min(sinMarca, n - 1)); k++) {
    z = (z * 1103515245 + 12345) & 0x7fffffff; hueca.add(z % n);
  }
  for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i;
    const q = clamp((p - ((i + j) / (cols + filas - 2)) * .5) * 3.2);
    if (q <= 0) continue;
    const bx = x + px * i + 5, by = y + py * j + 5, bw = px - 10, bh = py - 10;
    const puesta = !hueca.has(k);
    box(bx, by, bw * q, bh, 9, puesta ? col + '22' : '#ffffff0d', puesta ? col + '99' : '#ffffff22', 2);
    if (puesta && q > .6) visto(bx + bw * .5, by + bh * .5, Math.min(bw, bh) * .26, col, clamp((q - .6) * 2.5));
  }
}

// Muro con una puerta que se abre. `abre` de 0 a 1 gira la hoja; la fila que esperaba, pasa.
function muro(x, y, w, h, col, abre = 0, p = 1) {
  if (p <= 0) return;
  const hx = x + w * .34, hw = w * .32;
  c.save(); c.globalAlpha *= p;
  // El hueco, encendido por detrás: es lo que se ve cuando la hoja deja de taparlo.
  const luz = easeOut(abre);
  if (luz > .02) { c.save(); c.globalAlpha *= luz * .5; box(hx, y, hw, h, 0, col + '33'); c.restore(); }
  // Los dos machones. Van RELLENOS, no sólo de contorno: a contorno se leían como dos palos.
  for (const [bx, bw] of [[x, hx - x], [hx + hw, x + w - hx - hw]]) {
    box(bx, y, bw, h, 0, '#1b2227', col + '99', 4);
    trama(bx + 3, y + 3, bw - 6, h - 6, col + '30', 22);
  }
  // La hoja: se abre encogiendo sobre su canto izquierdo, y pierde cuerpo según se abre.
  const k = 1 - .93 * luz;
  if (k > .02) box(hx, y, hw * k, h, 0, '#161c20', col, 4);
  c.restore();
}

// Etiqueta de precio: rectángulo con la punta cortada y su ojal. Lo que diga va en el rótulo.
function etiqueta(x, y, w, h, col, p = 1) {
  if (p <= 0) return;
  const s = .9 + .1 * back(p), pico = h * .42;
  c.save(); c.globalAlpha *= p;
  const cx = x + w / 2, cy = y + h / 2;
  c.translate(cx, cy); c.scale(s, s); c.translate(-cx, -cy);
  c.beginPath();
  c.moveTo(x + pico, y); c.lineTo(x + w - 14, y);
  c.quadraticCurveTo(x + w, y, x + w, y + 14);
  c.lineTo(x + w, y + h - 14); c.quadraticCurveTo(x + w, y + h, x + w - 14, y + h);
  c.lineTo(x + pico, y + h); c.closePath();
  c.fillStyle = col + '1e'; c.fill(); c.strokeStyle = col; c.lineWidth = 4; c.stroke();
  disk(x + pico * .62, y + h / 2, 11, null, col, 4);
  c.restore();
}

// Sello: dos anillos concéntricos, ligeramente torcidos, como estampados a mano.
function sello(x, y, r, col, p = 1) {
  if (p <= 0) return;
  c.save(); c.globalAlpha *= p;
  c.translate(x, y); c.rotate(-.13); c.translate(-x, -y);
  const rr = r * (.78 + .22 * back(p));
  disk(x, y, rr, col + '14', col, 6);
  disk(x, y, rr * .78, null, col + 'aa', 3);
  c.restore();
}

// Carriles paralelos que avanzan A LA VEZ. Todos arrancan en el mismo instante: es lo que
// distingue esto de una secuencia de pasos.
function carriles(x, y, w, n, alto, sep, avance, col, p = 1) {
  for (let i = 0; i < n; i++) {
    const yy = y + i * (alto + sep);
    box(x, yy, w, alto, alto / 2, '#ffffff0d', '#ffffff24', 2);
    const q = clamp(avance * (.82 + .18 * ((i * 7) % 5) / 4));
    // Relleno FUERTE: a '33' las barras llenas no se distinguían de las vacías y los carriles
    // parecían todos sin empezar, que es justo lo contrario de lo que la plantilla dice.
    if (q > 0) {
      box(x, yy, w * q, alto, alto / 2, col + '66', col, 3);
      disk(x + w * q - alto / 2, yy + alto / 2, alto * .28, col);
    }
  }
}

// Chincheta sobre el campo: la gota, su anilla y la onda que sale del punto.
function chincheta(x, y, r, col, p = 1, t = 0) {
  if (p <= 0) return;
  const s = .7 + .3 * back(p);
  c.save(); c.globalAlpha *= p;
  const late = (Math.sin(t * 2.2) + 1) / 2;
  disk(x, y, r * (1.6 + late * 1.1), null, col + '33', 3);
  c.translate(x, y); c.scale(s, s); c.translate(-x, -y);
  c.beginPath();
  c.arc(x, y - r * 1.25, r, Math.PI * .82, Math.PI * .18);
  c.lineTo(x, y + r * .55); c.closePath();
  c.fillStyle = col; c.fill();
  disk(x, y - r * 1.25, r * .38, '#10161a');
  c.restore();
}

// ── Pildoras ─────────────────────────────────────────────────────────────────────────────────
const CHIP = {
  'R81:0': { grow: 'left', maxW: 420 }, 'R81:1': { grow: 'left', maxW: 420 },
  'R83:0': { maxW: 430 }, 'R83:1': { maxW: 430 },
  'R85:0': { maxW: 420 },
  'R89:0': { grow: 'left', maxW: 360 }, 'R89:1': { grow: 'right', maxW: 360 },
  'R90:0': { maxW: 400 }, 'R90:1': { maxW: 340 },
  'R92:0': { maxW: 380 }, 'R92:1': { maxW: 380 },
  'R93:0': { grow: 'left', maxW: 360 }, 'R93:1': { grow: 'right', maxW: 360 },
  'R94:0': { maxW: 300 }, 'R94:1': { maxW: 300 }, 'R94:2': { maxW: 300 },
  'R95:0': { maxW: 440 }, 'R95:1': { maxW: 440 },
  'R96:0': { maxW: 380 },
  'R97:0': { maxW: 340 }, 'R97:1': { maxW: 340 }, 'R97:2': { maxW: 340 }, 'R97:3': { maxW: 340 },
  'R100:0': { maxW: 280 }, 'R100:1': { maxW: 280 }, 'R100:2': { maxW: 280 },
};

// ── Deriva de cada foto ──────────────────────────────────────────────────────────────────────
// Variada a mano, igual que en la 004. Las que ALEJAN (zoom negativo) son las de lo que se
// queda atrás: R93 en la figura quieta, R81 en la lectura que se descarta.
const DERIVA = {
  'R81:protagonista': { travelX: -10, travelY:  -9, zoom:  .052 },
  'R82:fondo':        { travelX:  13, travelY: -10, zoom:  .040 },
  'R83:vieja':        { travelX:   8, travelY:   6, zoom: -.034 },
  'R83:nueva':        { travelX: -10, travelY: -11, zoom:  .056 },
  'R84:ep1':          { travelX:  -9, travelY:  -7, zoom:  .044 },
  'R84:ep2':          { travelX:   0, travelY:  -9, zoom:  .050 },
  'R84:ep3':          { travelX:   9, travelY:  -7, zoom:  .044 },
  'R85:lugar':        { travelX:  11, travelY:  -9, zoom:  .048 },
  'R86:pantalla':     { travelX:   0, travelY: -12, zoom:  .034 },
  'R87:pantalla':     { travelX:  -7, travelY:  -8, zoom:  .058 },
  'R88:cruce':        { travelX:  -8, travelY:  -7, zoom:  .060 },
  'R89:caso':         { travelX:  -9, travelY:  -8, zoom:  .062 },
  'R89:conjunto':     { travelX:  14, travelY: -11, zoom:  .034 },
  'R90:muestra':      { travelX:  10, travelY:  -9, zoom:  .048 },
  'R91:detras':       { travelX: -12, travelY: -10, zoom:  .056 },
  'R92:objeto':       { travelX:   9, travelY:  -8, zoom:  .050 },
  'R93:quieto':       { travelX:   7, travelY:   6, zoom: -.036 },
  'R93:enmarcha':     { travelX: -11, travelY: -11, zoom:  .058 },
  'R94:pide':         { travelX:  -8, travelY:  -7, zoom:  .048 },
  'R94:entrega':      { travelX:   8, travelY:  -7, zoom:  .048 },
  'R94:oculto':       { travelX:   0, travelY:  -9, zoom:  .054 },
  'R95:objeto':       { travelX:  -8, travelY:  -8, zoom:  .052 },
  'R96:sujeto':       { travelX:  10, travelY:  -9, zoom:  .046 },
  'R97:escena':       { travelX:   9, travelY:  -8, zoom:  .048 },
  'R98:termino':      { travelX:  -8, travelY:  -8, zoom:  .056 },
  'R99:escena':       { travelX:  12, travelY: -10, zoom:  .042 },
  'R100:e1':          { travelX:  -9, travelY:  -8, zoom:  .050 },
  'R100:e2':          { travelX:   0, travelY: -10, zoom:  .050 },
  'R100:e3':          { travelX:   9, travelY:  -8, zoom:  .050 },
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

