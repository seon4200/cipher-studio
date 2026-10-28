// CIPHER · tanda 005 · R81-R90 — diez movimientos de guion nuevos, todos con hueco de imagen.
//
// De donde salen: cuatro de cuatro videos de referencia de motion graphics (sin narracion:
// medido, cero cortes de silencio, o sea musica, asi que se leyeron las maquetas y no el
// audio) y dieciseis de medir 1.388 escenas reales de John -- 1.275 intenciones distintas,
// cada una con la confianza que le dio Jev. Donde Jev elige flojo es donde el catalogo no
// sabe dibujar lo que se esta narrando. Media global 0,54; lo que baja de ahi es un agujero.
//
// Dos hipotesis mias que la medicion tumbo y que por eso NO estan: "potencial frente a hecho"
// (54 escenas, 0,54) y "hecho fechado y situado" (25 escenas, 0,54). Parecian huecos al leer
// las peores escenas; contadas enteras, estan en la media.
//
// LOS HUECOS VAN `required: true` POR DECISION DE JOHN (27-10-2026), como la tanda 004.
// CADA HUECO SE SOSTIENE VACIO: con foto la pone, sin foto dibuja lo de siempre -- no un
// marco hueco --, que es la mecanica de las ranuras de icono, no la de slotCard.
//
// Lo demas: texto solo en title/labels/caption; ninguna declara `values`; el motor no escribe
// cifras (van en el rotulo y el dibujo las obedece, via `cifraDe`); nada de objetos fijos
// atados a un tema -- donde hace falta un objeto va como ranura de icono o como hueco.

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
// Van `required: true` POR DECISION DE JOHN (27-10-2026), igual que la tanda 004. Lo que
// cuesta esta medido: `local-catalog.ts:78` cuenta como `requiredSlots` solo los obligatorios
// y `candidatasParaReeleccion` reparte por ese numero, asi que estas veinte NO entran en la
// re-eleccion cuando la busqueda de imagenes vuelve vacia -- la piscina sin hueco se queda en
// 21, que sobre 112 plantillas es el 19 %. A cambio, con imagenes son de las primeras.
// Cambiarlo es un booleano en el indice; el motor no se toca.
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
// ── Las diez de este paquete ─────────────────────────────────────────────────────────────────
const defs = {

  // R81 · EL REPLANTEO.
  // El mismo hecho leído al revés. Arriba la lectura primera, que se tacha; en medio el DATO,
  // que no cambia; abajo la lectura nueva, encendida. La gracia está en que el dato es el mismo
  // objeto en pantalla: no se borra ni se vuelve a escribir, sólo cambia lo que lo rodea.
  // No es R60 (allí se desmiente una creencia falsa) ni R64 (allí se matiza al cerrar).
  R81: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    // La lectura que se cae.
    const a = easeOut(T(u, .35, .5));
    if (a > 0) {
      c.save(); c.globalAlpha *= a * (1 - .45 * easeOut(T(u, 1.15, .5)));
      write(lab(0), 540, 712 - 16 * (1 - a), 52, '#93a0a7', { align: 'center', max: 860, min: 28 });
      c.restore();
      line([[200, 694], [200 + 680 * easeOut(T(u, 1.0, .55)), 694]], C.dim, 5);
    }
    // EL DATO. Entra una vez y se queda quieto: es el ancla de la plantilla.
    const b = easeOut(T(u, .75, .7));
    if (b > 0) {
      c.save(); c.globalAlpha *= b;
      write(lab(1), 540, 980 - 12 * (1 - b), 148, C.white,
        { w: 400, fam: 'Editorial', align: 'center', max: 880, min: 58 });
      c.restore();
    }
    line([[330, 1046], [750, 1046]], ACC, 6, [], easeOut(T(u, 1.45, .5)));
    // La lectura nueva, sobre el mismo dato.
    const d = easeOut(T(u, 1.6, .7));
    if (d > 0) {
      c.save(); c.globalAlpha *= d;
      write(lab(2), 540, 1178 - 14 * (1 - d), 58, ACC, { align: 'center', max: 880, min: 30 });
      c.restore();
    }
    // Quien lo dice. Vacío, queda la pastilla con su icono y la escena se sostiene igual.
    hueco(u, 2.05, 'protagonista', 300, 1266, 480, 330, ACC,
      () => { box(300, 1266, 480, 330, 24, C.glass, '#ffffff2e', 3);
              icon('sujeto', 540, 1431, 96, ACC, { grosor: 1.7 }) || disk(540, 1431, 38, null, ACC, 5); },
      { r: 24 });
    pie(u, 2.6, 540, 1690, 900);
  } },

  // R82 · MÁS QUE A, ES B.
  // La redefinición hacia arriba: lo que se tenía por un oficio resulta ser otra cosa mayor.
  // La palabra pequeña arriba NO se tacha —no era mentira, era insuficiente—, sólo se apaga
  // cuando entra la grande. Ésa es toda la diferencia con R60.
  R82: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    const a = easeOut(T(u, .35, .5)), baja = easeOut(T(u, 1.5, .6));
    if (a > 0) {
      c.save(); c.globalAlpha *= a * (1 - .5 * baja);
      write(lab(0), 540, 742 - 14 * (1 - a), 54, '#9fadb4', { align: 'center', max: 820, min: 28 });
      c.restore();
    }
    line([[290, 806], [790, 806]], '#ffffff3a', 3, [], easeOut(T(u, .8, .5)));
    // La escena, de banda, por detrás de la palabra grande. Vacía: franja tramada y ya está.
    hueco(u, 1.1, 'fondo', 90, 896, 900, 620, ACC,
      () => { box(90, 896, 900, 620, 28, C.glass, '#ffffff22', 3); trama(100, 906, 880, 600, ACC + '1e', 30); },
      { r: 28 });
    // Un velo para que la palabra se lea encima de cualquier foto.
    const v = easeOut(T(u, 1.3, .5));
    // A .58 el velo se comía la foto entera y la banda quedaba como una caja gris. Con .32 la
    // imagen se ve y la palabra encima sigue leyéndose.
    if (v > 0) { c.save(); c.globalAlpha *= v * .32; box(90, 896, 900, 620, 28, '#0a0d0f'); c.restore(); }
    const p = easeOut(T(u, 1.55, .8));
    if (p > 0) {
      c.save(); c.globalAlpha *= p;
      write(lab(1), 540, 1230 - 10 * (1 - p), 136, C.white,
        { w: 400, fam: 'Editorial', align: 'center', max: 820, min: 54 });
      c.restore();
    }
    line([[360, 1304], [720, 1304]], ACC, 6, [], easeOut(T(u, 2.25, .5)));
    pie(u, 2.55, 540, 1664, 900);
  } },

  // R83 · DEJA DE X, EMPIEZA Y.
  // El canje imperativo. Las DOS mitades llevan la MISMA maqueta a propósito: así se ve que lo
  // único que cambia es la orden. Arriba lo que se deja, con el aspa; abajo lo que se empieza.
  R83: { col: C.blue, draw(u) {
    const mitad = (d, y, key, i, col, tachada) => {
      hueco(u, d, key, 100, y, 880, 420, col,
        () => { box(100, y, 880, 420, 26, C.glass, '#ffffff22', 3); rejilla(112, y + 12, 856, 396, 46); },
        { r: 26 });
      const v = easeOut(T(u, d + .2, .5));
      if (v > 0) { c.save(); c.globalAlpha *= v * .6; box(100, y, 880, 420, 26, '#0a0d0f'); c.restore(); }
      chip(i, u, d + .3, 140, y + 36, 420, col, C.bg);
      const p = easeOut(T(u, d + .45, .6));
      if (p > 0) {
        c.save(); c.globalAlpha *= p * (tachada ? .62 : 1);
        write(lab(i + 2), 540, y + 288 - 12 * (1 - p), 64, tachada ? '#9fadb4' : C.white,
          { align: 'center', max: 800, min: 32 });
        c.restore();
      }
      // El aspa arranca POR DEBAJO de la pastilla: empezando en y+70 le cruzaba el rótulo por
      // encima y lo partía. Tacha el texto, que es lo que se deja, no la etiqueta que lo nombra.
      if (tachada) aspas([180, y + 132, 900, y + 392], C.dim, easeOut(T(u, d + .95, .55)), 7);
    };
    costura(u, .3, ACC);
    // La mitad que se deja va en gris PLOMO, no en C.dim: sobre la pastilla, el texto oscuro
    // de `chip` sobre C.dim no se leía.
    mitad(.3, 600, 'vieja', 0, '#7f8d94', true);
    // La flecha del canje: de lo que se deja a lo que se empieza.
    senal([[540, 1046], [540, 1104]], ACC, easeOut(T(u, 1.35, .45)), 7);
    mitad(1.5, 1120, 'nueva', 1, ACC, false);
    pie(u, 2.7, 540, 1650, 900);
  } },

  // R84 · LO QUE SIEMPRE VUELVE.
  // Un patrón que reaparece tramo tras tramo. No es P06 (hitos distintos en una línea): aquí
  // es LA MISMA marca la que sale en todas las franjas, dibujada igual, para que se lea que
  // vuelve. Cuántas franjas salen lo dice cuántos rótulos de época vengan escritos.
  R84: { col: C.gold, draw(u) {
    costura(u, .3, ACC);
    const epocas = [0, 1, 2].filter(i => lab(i));
    const n = Math.max(2, epocas.length);
    const alto = 268, hueco0 = 616, sep = 28;
    for (let k = 0; k < n; k++) {
      const y = hueco0 + k * (alto + sep), d = .35 + k * .42;
      const p = easeOut(T(u, d, .55)); if (p <= 0) continue;
      c.save(); c.globalAlpha *= p;
      box(100, y, 880, alto, 24, C.glass, '#ffffff22', 3);
      c.restore();
      // la imagen de esa época
      hueco(u, d + .1, 'ep' + (k + 1), 118, y + 18, 300, alto - 36, ACC,
        () => { box(118, y + 18, 300, alto - 36, 18, '#ffffff0d', '#ffffff24', 2);
                trama(126, y + 26, 284, alto - 52, ACC + '1a', 22); }, { r: 18, filo: false });
      // el rótulo de la época
      const q = easeOut(T(u, d + .2, .5));
      if (q > 0) {
        c.save(); c.globalAlpha *= q;
        write(lab(k), 452, y + 118, 46, '#cdd7dc', { max: 390, min: 24 });
        c.restore();
      }
      // LA MISMA MARCA, dibujada igual en todas. Es el argumento de la plantilla.
      const m = easeOut(T(u, d + .34, .5));
      if (m > 0) {
        icon('marca', 880, y + alto / 2, 92, ACC, { grosor: 2 })
          || (disk(880, y + alto / 2, 42 * m, null, ACC, 5), disk(880, y + alto / 2, 16 * m, ACC));
      }
    }
    // La costura vertical que las cose: lo que las hace la misma cosa y no tres sueltas.
    line([[880, 650], [880, hueco0 + (n - 1) * (alto + sep) + alto - 34]], ACC + '66', 3, [10, 13],
      easeOut(T(u, 2.0, .6)));
    pie(u, 2.6, 540, 1690, 900);
  } },

  // R85 · EL LUGAR SEÑALADO.
  // Situar un hecho en un sitio. **No lleva silueta de ningún país**: una silueta real ataría
  // la plantilla a un tema y rompe la regla de que toda plantilla valga para cualquier vídeo.
  // Lo que hace de mapa es el campo con retícula; el punto y el rótulo ponen el resto.
  R85: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    panel(u, .22, 90, 600, 900, 560, ACC, { r: 30 });
    if (easeOut(T(u, .22, .55)) > .5) rejilla(102, 612, 876, 536, 52);
    // las dos reglas del borde: dan escala sin decir ninguna cifra
    const r = easeOut(T(u, .6, .5));
    if (r > 0) { c.save(); c.globalAlpha *= r; regla(126, 650, 440, 6, '#ffffff44', 18); c.restore(); }
    const px = 430, py = 912;
    // Otros puntos del campo, apagados, y el trazo que lleva hasta el que importa. Sin ellos el
    // recuadro se quedaba vacío y no se leía como un sitio, sino como una caja con una chincheta.
    const otros = [[214, 760], [330, 1062], [628, 742], [742, 1020], [856, 856]];
    const op = easeOut(T(u, .7, .6));
    if (op > 0) {
      c.save(); c.globalAlpha *= op * .55;
      for (const [ox, oy] of otros) { disk(ox, oy, 9, '#6d7b82'); disk(ox, oy, 18, null, '#ffffff1f', 2); }
      c.restore();
    }
    line([[214, 760], [330, 1062], [430, 912], [628, 742], [742, 1020], [856, 856]],
      '#ffffff26', 3, [9, 12], easeOut(T(u, .78, .7)));
    chincheta(px, py, 26, ACC, easeOut(T(u, .95, .6)), u);
    const nom = easeOut(T(u, 1.25, .5));
    if (nom > 0) {
      c.save(); c.globalAlpha *= nom;
      write(lab(0), px + 56, py + 14, 50, C.white, { max: 460, min: 26 });
      c.restore();
    }
    // del punto cuelga la foto del sitio
    guia([px, py + 34], [640, 1216], ACC + '88', easeOut(T(u, 1.55, .5)));
    hueco(u, 1.75, 'lugar', 300, 1240, 480, 356, ACC,
      () => { box(300, 1240, 480, 356, 24, C.glass, '#ffffff26', 3);
              icon('sitio', 540, 1418, 96, ACC, { grosor: 1.7 }) || disk(540, 1418, 38, null, ACC, 5); },
      { r: 24 });
    pie(u, 2.55, 540, 1690, 900);
  } },

  // R86 · LA PANTALLA DEL APARATO.
  // La interfaz como sujeto de la frase. El marco es GEOMETRÍA, no un móvil dibujado: un
  // aparato concreto —una marca, un botón reconocible— ataría la plantilla a un tema.
  R86: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    marco(286, 596, 508, 940, ACC, easeOut(T(u, .3, .6)));
    hueco(u, .62, 'pantalla', 310, 648, 460, 844, ACC,
      () => { box(310, 648, 460, 844, 22, '#0d1316', '#ffffff1c', 2);
              rejilla(322, 660, 436, 820, 54);
              icon('contenido', 540, 1070, 120, ACC + 'aa', { grosor: 1.6 })
                || box(400, 1010, 280, 120, 16, null, ACC + '55', 4); },
      { r: 22, filo: false });
    // la barra de estado y la de abajo: dos trazos, y ya se lee como pantalla
    const b = easeOut(T(u, .95, .5));
    if (b > 0) {
      c.save(); c.globalAlpha *= b * .7;
      line([[352, 690], [500, 690]], '#ffffff66', 5);
      line([[470, 1456], [610, 1456]], '#ffffff66', 6);
      c.restore();
    }
    chip(0, u, 1.5, 300, 1572, 480, ACC, C.bg);
    pie(u, 2.5, 540, 1716, 900);
  } },

  // R87 · EL GESTO SOBRE LA PANTALLA.
  // Un dedo que hace algo concreto. Comparte el marco con R86 a propósito —son la misma
  // familia de aparato—, pero aquí el sujeto es el GESTO: la anilla de contacto y la flecha
  // que dice hacia dónde. Sin la anilla esto sería R86 otra vez.
  R87: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    marco(286, 578, 508, 900, ACC, easeOut(T(u, .28, .6)));
    hueco(u, .58, 'pantalla', 310, 628, 460, 806, ACC,
      () => { box(310, 628, 460, 806, 22, '#0d1316', '#ffffff1c', 2); rejilla(322, 640, 436, 782, 54); },
      { r: 22, filo: false });
    // un velo bajo el gesto: sobre una captura cualquiera, la anilla tiene que verse igual
    const v = easeOut(T(u, .9, .5));
    if (v > 0) { c.save(); c.globalAlpha *= v * .38; box(310, 628, 460, 806, 22, '#070b0d'); c.restore(); }
    const gx = 540, gy = 1030;
    // la flecha del movimiento: nace en el punto de contacto
    senal([[gx, gy], [gx, gy - 190]], ACC, easeOut(T(u, 1.45, .55)), 7);
    anilla(gx, gy, 46, ACC, easeOut(T(u, 1.05, .5)), u);
    // la yema: un arco, no una mano dibujada
    const y2 = easeOut(T(u, 1.2, .5));
    if (y2 > 0) {
      c.save(); c.globalAlpha *= y2 * .9;
      c.beginPath(); c.arc(gx, gy + 128, 76, Math.PI * 1.08, Math.PI * 1.92);
      c.strokeStyle = C.white; c.lineWidth = 7; c.lineCap = 'round'; c.stroke();
      c.restore();
    }
    chip(0, u, 1.75, 300, 1520, 480, ACC, C.bg);
    pie(u, 2.5, 540, 1700, 900);
  } },

  // R88 · LA REJILLA CON UN CRUCE.
  // Una malla donde lo que importa es dónde se cruzan una fila y una columna.
  // No es R41: aquello es una matriz SEMÁNTICA de 2×2 (urgente/importante). Esto es una malla
  // física con un punto marcado, y por eso se describen con palabras distintas — si se
  // parecieran en la descripción, Jev dudaría entre las dos.
  R88: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    panel(u, .22, 90, 600, 900, 660, ACC, { r: 30 });
    const p = easeOut(T(u, .4, .9));
    malla(150, 648, 780, 564, 9, 7, 5, 3, ACC, p, u);
    chip(0, u, 1.5, 120, 1288, 380, ACC, C.bg);
    guia([624, 1230], [540, 1360], ACC + '88', easeOut(T(u, 1.7, .5)));
    hueco(u, 1.9, 'cruce', 300, 1382, 480, 300, ACC,
      () => { box(300, 1382, 480, 300, 24, C.glass, '#ffffff26', 3);
              icon('cruce', 540, 1532, 92, ACC, { grosor: 1.8 }) || anilla(540, 1532, 40, ACC, 1, u); },
      { r: 24 });
    pie(u, 2.65, 540, 1750, 900);
  } },

  // R89 · DEL CASO AL SISTEMA.
  // Abrir el plano: de un caso suelto al conjunto que lo contiene. Es LO CONTRARIO de P03,
  // que va del conjunto al detalle, y por eso las escuadras se ABREN en vez de cerrarse.
  R89: { col: C.gold, draw(u) {
    costura(u, .3, ACC);
    // el caso, encuadrado estrecho
    hueco(u, .35, 'caso', 390, 616, 300, 282, ACC,
      () => { box(390, 616, 300, 282, 20, C.glass, '#ffffff26', 3);
              icon('caso', 540, 757, 86, ACC, { grosor: 1.8 }) || disk(540, 757, 34, null, ACC, 5); },
      { r: 20 });
    // las escuadras se abren del caso hacia fuera: ése es el movimiento entero
    const ab = easeOut(T(u, .95, .8));
    const x0 = 390 - 300 * ab, x1 = 690 + 300 * ab, y0 = 616 - 10 * ab, y1 = 898 + 86 * ab;
    escuadras([Math.max(70, x0), y0, Math.min(1010, x1), y1], ACC, easeOut(T(u, .9, .5)), 56);
    chip(0, u, .75, 120, 930, 360, C.dim, C.bg);
    senal([[540, 1026], [540, 1086]], ACC, easeOut(T(u, 1.55, .45)), 7);
    // el conjunto que lo contenía
    hueco(u, 1.75, 'conjunto', 90, 1108, 900, 440, ACC,
      () => { box(90, 1108, 900, 440, 26, C.glass, '#ffffff22', 3); rejilla(102, 1120, 876, 416, 48); },
      { r: 26 });
    chip(1, u, 2.25, 600, 1570, 380, ACC, C.bg);
    pie(u, 2.7, 540, 1736, 900);
  } },

  // R90 · YA ESTÁ EN TODAS PARTES.
  // Algo que dejó de ser noticia porque está en todos lados. Es lo contrario de `campo` (R63),
  // donde unos pocos destacan entre muchos: aquí lo raro es el que NO lo lleva.
  // Vecina de R60, pero al revés: R60 muestra una creencia extendida PARA TACHARLA; ésta
  // afirma la extensión y no la desmiente.
  R90: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    panel(u, .22, 90, 600, 900, 580, ACC, { r: 30 });
    // cuántas quedan sin la marca lo dice el rótulo; si no dice número, dos.
    const sin = cifraDe(1, 2);
    teselas(126, 636, 828, 508, 6, 4, sin, ACC, easeOut(T(u, .45, .95)));
    chip(0, u, .55, 120, 1216, 400, ACC, C.bg);
    chip(1, u, 1.85, 580, 1216, 380, C.dim, C.bg);
    hueco(u, 2.0, 'muestra', 300, 1314, 480, 300, ACC,
      () => { box(300, 1314, 480, 300, 24, C.glass, '#ffffff26', 3);
              icon('cosa', 540, 1464, 92, ACC, { grosor: 1.8 }) || visto(540, 1464, 44, ACC, 1); },
      { r: 24 });
    pie(u, 2.6, 540, 1700, 900);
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
