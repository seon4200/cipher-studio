// CIPHER · tanda 005 · R91-R100 — diez movimientos de guion nuevos, todos con hueco de imagen.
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

  // R91 · LO CERRADO QUE SE ABRE.
  // Una barrera que cae y deja pasar a quien no pasaba. De todo lo que medí sobre 1.275
  // intenciones reales, ésta es la peor servida: media 0,26 frente a 0,54 global.
  // No es R40 (los requisitos para entrar, que siguen ahí): aquí la condición DESAPARECE.
  R91: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    const abre = easeOut(T(u, 1.25, .85));
    // El suelo PRIMERO: dibujado después, cruzaba el muro por encima y parecía atravesarlo.
    const esp = easeOut(T(u, .45, .5));
    if (esp > 0) line([[110, 1148], [970, 1148]], '#ffffff2e', 4, [], esp);
    muro(430, 660, 480, 488, ACC, abre, easeOut(T(u, .3, .6)));
    // LA COLA NO SE MUEVE. La primera versión los hacía cruzar, y al final del plano los cuatro
    // acababan amontonados encima del muro: no se leía ni la cola ni el paso. Ahora la fila se
    // queda donde estaba y lo que cambia es que APARECE UNO AL OTRO LADO, que es el argumento.
    for (let i = 0; i < 3; i++) {
      const q = easeOut(T(u, .45 + i * .1, .45)); if (q <= 0) continue;
      c.save(); c.globalAlpha *= q * (1 - .25 * abre);
      const x = 180 + i * 86;
      icon('quien', x, 1046, 84, '#9fadb4', { grosor: 2 }) || disk(x, 1046, 32, null, '#9fadb4', 5);
      c.restore();
    }
    // el que ya pasó: al otro lado y encendido
    const paso = easeOut(T(u, 1.55, .6));
    if (paso > 0) {
      c.save(); c.globalAlpha *= paso;
      icon('quien', 988, 1046, 88, ACC, { grosor: 2.1 }) || disk(988, 1046, 34, null, ACC, 5);
      c.restore();
      senal([[700, 1046], [930, 1046]], ACC, paso, 6);
    }
    chip(0, u, .6, 110, 1224, 400, '#7f8d94', C.bg);
    chip(1, u, 1.9, 570, 1224, 400, ACC, C.bg);
    // lo que había al otro lado, y que ahora se ve
    hueco(u, 1.75, 'detras', 300, 1326, 480, 320, ACC,
      () => { box(300, 1326, 480, 320, 24, C.glass, '#ffffff26', 3);
              icon('fondo', 540, 1486, 92, ACC, { grosor: 1.8 }) || disk(540, 1486, 38, null, ACC, 5); },
      { r: 24 });
    pie(u, 2.7, 540, 1736, 900);
  } },

  // R92 · EL PRECIO QUE ALCANZA.
  // Cuánto llega a valer algo. La cifra la escribe el director en el rótulo: el motor dibuja
  // la etiqueta y nada más. Medida: 3 escenas reales, media 0,27.
  R92: { col: C.gold, draw(u) {
    costura(u, .3, ACC);
    hueco(u, .35, 'objeto', 240, 616, 600, 520, ACC,
      () => { box(240, 616, 600, 520, 28, C.glass, '#ffffff26', 3);
              rejilla(254, 630, 572, 492, 50);
              icon('cosa', 540, 876, 140, ACC, { grosor: 1.6 }) || disk(540, 876, 60, null, ACC, 6); },
      { r: 28 });
    // La etiqueta va DEBAJO y centrada, colgando de un hilo. Puesta encima de la foto, como
    // estaba, se montaba sobre ella y el rótulo salía cortado.
    line([[540, 1136], [540, 1196]], '#ffffff66', 4, [], easeOut(T(u, 1.0, .45)));
    etiqueta(310, 1196, 460, 172, ACC, easeOut(T(u, 1.2, .6)));
    const p = easeOut(T(u, 1.55, .5));
    if (p > 0) {
      c.save(); c.globalAlpha *= p;
      write(lab(0), 580, 1304, 68, ACC, { align: 'center', max: 330, min: 30 });
      c.restore();
    }
    chip(1, u, 2.0, 240, 1424, 600, C.dim, C.bg);
    pie(u, 2.5, 540, 1604, 900);
  } },

  // R93 · DE LA COMODIDAD A LA ACCIÓN.
  // Dejar de pensarlo y hacerlo. Un lado en penumbra con la figura quieta, el otro encendido
  // con la figura en marcha, y el umbral marcado entre los dos. Medida: 7 escenas, media 0,35.
  // No es R10 (presente y estado deseado, que es una aspiración): aquí el paso ya se da.
  R93: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    const cruza = easeOut(T(u, 1.4, .8));
    // el lado cómodo, que se apaga
    hueco(u, .35, 'quieto', 90, 616, 420, 620, C.dim,
      () => { box(90, 616, 420, 620, 26, C.glass, '#ffffff1c', 3); trama(102, 628, 396, 596, '#ffffff14', 26); },
      { r: 26 });
    // El velo del lado cómodo es SUAVE: a .55 el panel se quedaba casi negro y la foto no se
    // veía, con lo que el contraste entre los dos lados dejaba de leerse.
    const ap = easeOut(T(u, 1.5, .6));
    if (ap > 0) { c.save(); c.globalAlpha *= ap * .3; box(90, 616, 420, 620, 26, '#070b0d'); c.restore(); }
    // el umbral
    line([[540, 600], [540, 1252]], ACC + (cruza > .5 ? 'ff' : '55'), 5, [16, 16], easeOut(T(u, .85, .5)));
    // el lado en marcha, que se enciende
    hueco(u, 1.25, 'enmarcha', 570, 616, 420, 620, ACC,
      () => { box(570, 616, 420, 620, 26, C.glass, '#ffffff26', 3); rejilla(582, 628, 396, 596, 46); },
      { r: 26 });
    // quien cruza: la misma figura, de un lado al otro
    const fx = 300 + 440 * cruza;
    if (easeOut(T(u, .6, .5)) > 0) {
      icon('quien', fx, 1330, 104, cruza > .5 ? ACC : '#8d9aa0', { grosor: 2 })
        || disk(fx, 1330, 42, null, cruza > .5 ? ACC : '#8d9aa0', 6);
    }
    senal([[330, 1430], [750, 1430]], ACC, easeOut(T(u, 1.55, .6)), 7);
    chip(0, u, .7, 110, 1512, 360, C.dim, C.bg);
    chip(1, u, 2.0, 610, 1512, 360, ACC, C.bg);
    pie(u, 2.65, 540, 1716, 900);
  } },

  // R94 · EL ENGAÑO EN PASOS.
  // Una parte pide y la otra entrega, sin saber para qué. Lo que lo hace engaño y no un
  // trámite es la TERCERA pieza: la intención que no se dijo, aparte y marcada.
  // Medida: 23 escenas reales, media 0,44. No es P04 (tres pasos neutros).
  R94: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    const vineta = (d, x, key, i, col) => {
      hueco(u, d, key, x, 616, 272, 300, col,
        () => { box(x, 616, 272, 300, 20, C.glass, '#ffffff22', 3);
                icon('p' + (i + 1), x + 136, 766, 84, col, { grosor: 1.8 }) || disk(x + 136, 766, 34, null, col, 5); },
        { r: 20 });
      chip(i, u, d + .3, x, 936, 272, col, C.bg);
    };
    vineta(.35, 92, 'pide', 0, ACC);
    senal([[378, 766], [428, 766]], ACC, easeOut(T(u, .9, .4)), 6);
    vineta(1.0, 440, 'entrega', 1, ACC);
    senal([[726, 766], [776, 766]], ACC, easeOut(T(u, 1.5, .4)), 6);
    vineta(1.6, 788, 'oculto', 2, C.dim);
    // LA INTENCIÓN QUE NO SE DIJO. Va aparte, por debajo y con su aspa: es el argumento.
    const d = easeOut(T(u, 2.05, .6));
    if (d > 0) {
      c.save(); c.globalAlpha *= d;
      box(140, 1066, 800, 300, 26, '#1a1114', ACC + '66', 3);
      trama(152, 1078, 776, 276, ACC + '1e', 26);
      c.restore();
      guia([924, 936], [860, 1066], ACC + '88', d);
      write(lab(3), 540, 1196, 56, ACC, { align: 'center', max: 720, min: 28 });
      cruz(540, 1300, 44, ACC, easeOut(T(u, 2.4, .5)));
    }
    pie(u, 2.7, 540, 1470, 900);
  } },

  // R95 · LO QUE ESTÁ PROHIBIDO.
  // Una norma que impide algo concreto. El aspa es un SIGNO, no texto del ejemplo.
  // Medida: 10 escenas, media 0,48. No es R38 (una barrera que protege de un riesgo que
  // llega de fuera): aquí lo prohibido es el objeto mismo.
  R95: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    hueco(u, .35, 'objeto', 260, 616, 560, 520, ACC,
      () => { box(260, 616, 560, 520, 28, C.glass, '#ffffff26', 3);
              icon('cosa', 540, 876, 150, '#9fadb4', { grosor: 1.7 }) || disk(540, 876, 62, null, '#9fadb4', 6); },
      { r: 28 });
    // el aspa encima, y la anilla que la cierra
    const p = easeOut(T(u, 1.15, .7));
    if (p > 0) {
      disk(540, 876, 190 * (.84 + .16 * p), null, ACC, 9);
      aspas([416, 752, 664, 1000], ACC, p, 11);
    }
    chip(0, u, 1.75, 180, 1196, 720, ACC, C.bg);
    // la excepción, si la hay: en gris y más pequeña, porque matiza y no manda
    const e = easeOut(T(u, 2.15, .55));
    if (e > 0 && lab(1)) {
      c.save(); c.globalAlpha *= e;
      write(lab(1), 540, 1346, 44, '#9fadb4', { align: 'center', max: 760, min: 24 });
      c.restore();
    }
    pie(u, 2.6, 540, 1500, 900);
  } },

  // R96 · EL TRÁMITE RESUELTO.
  // Una instancia oficial que decide y cierra. El sello son dos anillos: NI una palabra ni
  // una cifra dentro, que serían texto del ejemplo. Lo que resuelve va en el rótulo.
  R96: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    // el documento
    const p = easeOut(T(u, .3, .6));
    if (p > 0) {
      c.save(); c.globalAlpha *= p;
      const s = .95 + .05 * p;
      c.translate(540, 1000); c.rotate(-.018); c.scale(s, s); c.translate(-540, -1000);
      box(230, 640, 620, 720, 16, '#f3f1ea', '#ffffff2e', 2);
      for (let i = 0; i < 9; i++) {
        const w = i === 0 ? 300 : (i % 3 === 2 ? 360 : 470);
        line([[290, 724 + i * 56], [290 + w, 724 + i * 56]], i === 0 ? '#2b3338' : '#9aa5ab', i === 0 ? 9 : 5);
      }
      c.restore();
    }
    sello(770, 1256, 118, ACC, easeOut(T(u, 1.35, .7)));
    const r = easeOut(T(u, 1.75, .5));
    if (r > 0) {
      c.save(); c.globalAlpha *= r;
      write(lab(0), 540, 1452, 56, ACC, { align: 'center', max: 820, min: 28 });
      c.restore();
    }
    // a quién o a qué afecta
    hueco(u, 2.05, 'sujeto', 360, 1496, 360, 240, ACC,
      () => { box(360, 1496, 360, 240, 20, C.glass, '#ffffff26', 3);
              icon('sujeto', 540, 1616, 84, ACC, { grosor: 1.8 }) || disk(540, 1616, 34, null, ACC, 5); },
      { r: 20 });
    pie(u, 2.65, 540, 1806, 900);
  } },

  // R97 · VARIAS COSAS A LA VEZ.
  // Simultaneidad, no secuencia. P04 y R16 son pasos EN ORDEN; aquí todos los carriles
  // arrancan en el mismo instante, y eso es justo lo que hay que ver.
  R97: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    const nom = [0, 1, 2, 3].filter(i => lab(i));
    const n = Math.max(2, Math.min(4, nom.length));
    const y0 = 660, alto = 76, sep = 112;
    // TODOS a la vez: un solo `avance` para los n carriles, no uno escalonado por carril.
    const avance = easeOut(T(u, .55, 1.5));
    carriles(150, y0, 790, n, alto, sep, avance, ACC, 1);
    for (let i = 0; i < n; i++) {
      const q = easeOut(T(u, .4, .5)); if (q <= 0) continue;
      c.save(); c.globalAlpha *= q;
      write(lab(i), 150, y0 + i * (alto + sep) - 18, 42, '#cdd7dc', { max: 600, min: 24 });
      c.restore();
      icon('c' + (i + 1), 980, y0 + i * (alto + sep) + alto / 2, 62, ACC, { grosor: 1.9 })
        || disk(980, y0 + i * (alto + sep) + alto / 2, 24, null, ACC, 4);
    }
    // la línea de salida: una sola para todos, que es el argumento de la plantilla
    line([[150, y0 - 44], [150, y0 + (n - 1) * (alto + sep) + alto + 26]], ACC, 6, [],
      easeOut(T(u, .45, .5)));
    hueco(u, 1.95, 'escena', 300, y0 + n * (alto + sep) + 40, 480, 280, ACC,
      () => { box(300, y0 + n * (alto + sep) + 40, 480, 280, 24, C.glass, '#ffffff26', 3); },
      { r: 24 });
    pie(u, 2.65, 540, 1790, 900);
  } },

  // R98 · LA OPERACIÓN QUE LO EXPLICA.
  // Una cuenta usada como metáfora. El motor dibuja los SIGNOS (× y =) y las cajas; lo que va
  // dentro lo escribe el director en los rótulos. Si el motor pusiera cifras, saldrían las del
  // ejemplo en todos los vídeos — que es el fallo que esta tanda tiene prohibido repetir.
  R98: { col: C.gold, draw(u) {
    costura(u, .3, ACC);
    const caja = (d, x, y, w, h, i, col) => {
      const p = easeOut(T(u, d, .55)); if (p <= 0) return;
      c.save(); c.globalAlpha *= p;
      const s = .88 + .12 * back(easeOut(T(u, d, .55)));
      c.translate(x + w / 2, y + h / 2); c.scale(s, s); c.translate(-x - w / 2, -y - h / 2);
      box(x, y, w, h, 22, col + '1a', col, 4);
      write(lab(i), x + w / 2, y + h / 2 + 24, 70, col, { align: 'center', max: w - 40, min: 30 });
      c.restore();
    };
    // el término ilustrado: lleva la foto
    hueco(u, .35, 'termino', 110, 700, 300, 300, ACC,
      () => { box(110, 700, 300, 300, 22, C.glass, '#ffffff26', 3);
              icon('que', 260, 850, 96, ACC, { grosor: 1.8 }) || disk(260, 850, 38, null, ACC, 5); },
      { r: 22 });
    const p1 = easeOut(T(u, .55, .5));
    if (p1 > 0) { c.save(); c.globalAlpha *= p1; write(lab(0), 260, 1066, 46, '#cdd7dc', { align: 'center', max: 300, min: 22 }); c.restore(); }
    // el signo de multiplicar: SIGNO, no texto
    const sx = easeOut(T(u, .85, .45));
    if (sx > 0) aspas([446, 806, 530, 890], ACC, sx, 9);
    caja(1.05, 566, 700, 300, 300, 1, ACC);
    // el igual
    const ig = easeOut(T(u, 1.55, .45));
    if (ig > 0) { line([[460, 1216], [620, 1216]], ACC, 9, [], ig); line([[460, 1268], [620, 1268]], ACC, 9, [], ig); }
    caja(1.8, 290, 1330, 500, 260, 2, C.white === ACC ? ACC : ACC);
    pie(u, 2.6, 540, 1700, 900);
  } },

  // R99 · EL DATO QUE NO SE PUBLICA.
  // Se sabe que pasa, pero la cifra no está. La casilla vacía lleva un interrogante —que es un
  // SIGNO— y NO se inventa ningún número: las demás casillas tampoco llevan cifra del motor,
  // sólo la altura que el director describe en el rótulo.
  R99: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    panel(u, .22, 90, 600, 900, 620, ACC, { r: 30 });
    if (easeOut(T(u, .22, .55)) > .5) rejilla(102, 612, 876, 596, 48);
    const base = 1160, xs = [206, 352, 498, 644, 790], alt = [210, 268, 326, 0, 392];
    const falta = 3;
    for (let i = 0; i < 5; i++) {
      const p = easeOut(T(u, .5 + i * .12, .5)); if (p <= 0) continue;
      c.save(); c.globalAlpha *= p;
      if (i === falta) {
        // la que no está: contorno punteado y el interrogante
        const h = 300;
        c.setLineDash([12, 12]);
        box(xs[i] - 46, base - h, 92, h, 12, '#ffffff08', ACC + '99', 4);
        c.setLineDash([]);
        write('?', xs[i], base - h / 2 + 32, 92, ACC, { align: 'center', max: 80, w: 700 });
      } else {
        box(xs[i] - 46, base - alt[i] * p, 92, alt[i] * p, 12, ACC + '26', ACC, 3);
      }
      c.restore();
    }
    line([[150, base], [930, base]], '#ffffff4d', 4);
    chip(0, u, 1.6, 120, 1216, 420, ACC, C.bg);
    chip(1, u, 2.05, 580, 1216, 400, C.dim, C.bg);
    hueco(u, 2.2, 'escena', 300, 1318, 480, 280, ACC,
      () => { box(300, 1318, 480, 280, 24, C.glass, '#ffffff26', 3); },
      { r: 24 });
    pie(u, 2.7, 540, 1690, 900);
  } },

  // R100 · EL MISMO PATRÓN EN VARIOS.
  // Tres ejemplares distintos donde se repite lo mismo. La marca se dibuja IGUAL en los tres
  // —misma forma, mismo tamaño, misma posición relativa— porque si cambiara dejaría de
  // demostrar lo que la frase dice. No es R51: allí tres casos SOSTIENEN una afirmación;
  // aquí lo que se enseña es que el patrón es literalmente el mismo.
  R100: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    const xs = [92, 404, 716], w = 272;
    for (let i = 0; i < 3; i++) {
      const d = .35 + i * .34;
      hueco(u, d, 'e' + (i + 1), xs[i], 646, w, 420, ACC,
        () => { box(xs[i], 646, w, 420, 22, C.glass, '#ffffff22', 3);
                rejilla(xs[i] + 12, 658, w - 24, 396, 42); }, { r: 22 });
      // LA MISMA MARCA, encima de cada uno. Un espiral de puntos, idéntico en los tres.
      const m = easeOut(T(u, d + .35, .6));
      if (m > 0) {
        c.save(); c.globalAlpha *= m;
        const cx = xs[i] + w / 2, cy = 856;
        for (let k = 0; k < 14; k++) {
          const a = k * 2.399, rr = 13 * Math.sqrt(k + 1);
          if (k / 14 > m) break;
          disk(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 7, ACC);
        }
        c.restore();
      }
      chip(i, u, d + .5, xs[i], 1090, w, ACC, C.bg);
    }
    // la llave que los abarca: lo que dice que es el mismo patrón y no tres cosas sueltas
    const ll = easeOut(T(u, 2.05, .6));
    if (ll > 0) {
      c.save(); c.globalAlpha *= ll;
      line([[120, 1212], [960, 1212]], ACC + '88', 4);
      line([[540, 1212], [540, 1262]], ACC + '88', 4);
      c.restore();
      write(lab(3), 540, 1348, 58, C.white, { align: 'center', max: 840, min: 30 });
    }
    pie(u, 2.7, 540, 1560, 900);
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
