// CIPHER · tanda 002b · R54–R58 — cinco plantillas de BARRAS con hueco de imagen.
//
// ── SEGUNDA VERSIÓN ──────────────────────────────────────────────────────────────────────────
// La primera se quedó pobre y John lo dijo claro: «se miran muy básicas». Tenía razón. Cada
// cuadro era una foto, una fila de barras, dos pastillas y mucho negro alrededor: cinco cosas
// sueltas en un lienzo de 1080 × 1920. El mismo fallo que ya había salido en los vídeos, y la
// salida es la misma: **densidad, seis elementos enlazados como mínimo**.
//
// Aquí la densidad NO puede venir de poner más texto. Un texto que el motor dibuja y que Cipher
// no escribe sale en pantalla con las palabras del ejemplo —es el fallo de P35, que enseñaba
// «BROWN» en un clip sobre placas tectónicas— y el validador lo marca como error. Así que sólo
// hay dos sitios de donde sacarla, y de los dos se saca:
//
//   1  GEOMETRÍA que no dice nada por sí sola pero estructura el cuadro: el panel de cristal
//      con su rejilla, la regla de marcas sin cifras, las escuadras, las guías punteadas, la
//      línea de tendencia sobre las cimas, la trama de lo que falta, los puntos de recuento.
//   2  MÁS HUECOS DE IMAGEN. Las cinco pasan de uno a **dos**, y eso suma por partida doble:
//      llena el cuadro y le da al director otro sitio donde colocar algo suyo.
//
// Y las composiciones ocupan el alto entero, de 560 a 1790, en vez de amontonarse en el centro.
//
// ── LA DECISIÓN QUE MANDA EN TODAS ───────────────────────────────────────────────────────────
//
//   **Las barras son una FORMA, no una cantidad.** Sus alturas están fijadas en el diseño y el
//   director no las escribe. No hay ni una cifra impresa, y ninguna declara `values`.
//
// `local-catalog.ts:71` descarta cualquier plantilla cuyos campos editables incluyan `values`
// —son los gráficos de datos, y nadie le da cifras al pipeline—, así que una plantilla de
// barras «de verdad» nacería muerta. La salida es separar las dos cosas:
//
//   la CANTIDAD   la da un dato que aquí no existe      → fuera
//   la FORMA      sube, cae, una destaca, dos no empatan → eso sí lo dice una frase
//
// LAS FLECHAS entran **después** de las imágenes y de las barras, nunca antes: primero están
// las cosas en el cuadro, y luego la flecha dice qué tienen que ver.
//
//   R54  sube, con el antes y el después arriba      algo que venía creciendo
//   R55  cae, con lo que se perdió tramado           algo que se vino abajo
//   R56  muchas bajas y una alta, con su norma       un caso que se sale de la norma
//   R57  dos fichas enfrentadas, una columna cada una  dos opciones comparadas
//   R58  barras sobre la escena, con detalle aparte  una tendencia pegada al sitio donde pasa
//
// Resto del contrato: huecos `photo` (ningún `cutout`), texto sólo en `title`, `labels` y
// `caption`, todo legible con los huecos vacíos, fondo y paleta iguales que en r01-r48.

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

// ── Estado de la escena en curso ─────────────────────────────────────────────────────────────
let SC = null, IMG = {}, BG = null;
// El acento EN USO. Lo fija `renderAt` con el `accent` del preset, de modo que cambiar
// ese campo recolorea la plantilla entera y no solo el titulo, que es lo que pasaba
// cuando cada dibujo llevaba su color escrito a mano.
let ACC = C.blue;
const lab = i => String((SC && SC.labels && SC.labels[i]) || '').trim();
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

// ── EL INVENTARIO DE APOYO ───────────────────────────────────────────────────────────────────
// Todo lo de aquí es geometría: no dice nada por sí solo, pero es lo que convierte un objeto
// suelto en un cuadro. Nada de esto lleva texto, a propósito.

// Panel de cristal: el sitio donde pasan las cosas. Sin él las barras flotan en el vacío.
function panel(u, d, x, y, w, h, col, o = {}) {
  pop(u, d, () => {
    box(x, y, w, h, o.r ?? 28, C.glass, '#ffffff33', 3);
    if (o.filo !== false) box(x, y, w, 6, 3, col + 'cc');
  }, { x: x + w / 2, y: y + h / 2, from: .95, dy: 24, len: o.len ?? .55 });
}

// Rejilla de puntos dentro de un panel. Da fondo sin competir con nada.
function rejilla(x, y, w, h, paso = 44, col = '#ffffff1c') {
  c.save(); c.beginPath(); c.roundRect(x, y, w, h, 24); c.clip();
  for (let j = y + paso * .6; j < y + h; j += paso)
    for (let i = x + paso * .6; i < x + w; i += paso) { c.beginPath(); c.arc(i, j, 2.4, 0, Math.PI * 2); c.fillStyle = col; c.fill(); }
  c.restore();
}

// Trama diagonal: para marcar un área que importa por lo que NO hay en ella.
function trama(x, y, w, h, col = '#ffffff22', paso = 26) {
  if (h <= 2) return;
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  for (let i = -h; i < w + h; i += paso) line([[x + i, y], [x + i + h, y + h]], col, 2);
  c.restore();
}

// Regla de marcas, sin cifras. Dice «esto se mide» sin inventar ningún número.
function regla(x, y, h, n = 5, col = '#ffffff55', largo = 22) {
  for (let i = 0; i <= n; i++) {
    const yy = y + h * i / n, L = i % 2 ? largo * .55 : largo;
    line([[x, yy], [x + L, yy]], col, i % 2 ? 2 : 3);
  }
  line([[x, y], [x, y + h]], col, 2);
}

// Las cuatro esquinas que encuadran algo sin taparlo.
function escuadras(caja, col, p = 1, g = 60) {
  if (p <= 0) return;
  const [x0, y0, x1, y1] = caja, m = 22 * (1 - p);
  c.save(); c.globalAlpha *= Math.min(1, p * 1.3);
  [[x0 - m, y0 - m, 1, 1], [x1 + m, y0 - m, -1, 1], [x0 - m, y1 + m, 1, -1], [x1 + m, y1 + m, -1, -1]]
    .forEach(([x, y, sx, sy]) => line([[x + g * sx, y], [x, y], [x, y + g * sy]], col, 5));
  c.restore();
}

// Guía punteada entre dos puntos, con su nudo al final.
function guia(a, b, col = '#ffffff55', p = 1) {
  if (p <= 0) return;
  line([a, b], col, 3, [11, 13], p);
  if (p > .9) disk(b[0], b[1], 7, col);
}

// Puntos de recuento: tres pepitas que dicen «hay varios» sin escribir cuántos.
function pepitas(x, y, n, col, p = 1, paso = 22) {
  if (p <= 0) return;
  for (let i = 0; i < n; i++) disk(x + i * paso, y, 5.5, i < n * p ? col : '#ffffff22');
}

// ── LA FLECHA INDICADORA ─────────────────────────────────────────────────────────────────────
function senal(points, col = C.teal, p = 1, w = 7) {
  if (p <= 0) return;
  line(points, col, w, [], p);
  if (p < .18) return;
  const pts = upTo(points, p), a = pts[pts.length - 2], b = pts[pts.length - 1];
  const v = Math.atan2(b[1] - a[1], b[0] - a[0]), L = 26;
  line([[b[0] - L * Math.cos(v - .48), b[1] - L * Math.sin(v - .48)], b,
        [b[0] - L * Math.cos(v + .48), b[1] - L * Math.sin(v + .48)]], col, w);
}

// ── LAS BARRAS ───────────────────────────────────────────────────────────────────────────────
// Antes cada barra solo crecia con un `easeOut` y se paraba: subia y ahi se quedaba, que es lo
// que se veia basico. Ahora cada una hace tres cosas.
//
//  1  REBASA Y SE ASIENTA. `back` la pasa de largo un poco y la devuelve, asi que la barra
//     tiene peso en vez de deslizarse hasta su marca.
//  2  ATERRIZA. Al llegar, un destello corto le recorre la cima y la barra marcada suelta
//     ademas un anillo que se abre y se apaga. Es lo que dice CUAL importa sin escribirlo.
//  3  EL GRUPO RESPIRA. Cuando ya han llegado todas, un brillo cruza la fila de izquierda a
//     derecha, una sola vez. Sin eso el ultimo segundo de la escena esta muerto.
//
// Las grises van en gris FRIO NEUTRO, no tenidas hacia el acento. Se probo tenirlas y salio
// pardo con el naranja y oliva con el amarillo: es el mismo aviso que lleva escrito el motor
// de r29-r48 -- un tinte del acento sobre negro se lee verde oscuro o marron -- y vale igual
// para una barra que para un panel.
function barras(u, d, x, y, w, h, alturas, col, o = {}) {
  const n = alturas.length, hueco = o.hueco ?? 16;
  const bw = (w - hueco * (n - 1)) / n, marcada = o.marcada ?? -1;
  const paso = o.paso ?? .09, sube = o.sube ?? .52;
  line([[x - 14, y + h], [x + w + 14, y + h]], '#ffffff44', 4, [], easeOut(T(u, d, .4)));
  for (let i = 0; i < n; i++) {
    const arranca = d + .08 + i * paso;
    const t = T(u, arranca, sube);
    if (t <= 0) continue;
    const p = back(t);                       // rebasa y vuelve
    const esta = i === marcada;
    const bh = h * alturas[i] * p, bx = x + i * (bw + hueco), r = Math.min(14, bw * .22);
    c.save(); c.globalAlpha *= Math.min(1, t * 4);
    box(bx, y + h - bh, bw, bh, r, esta ? col : (o.gris || '#49575e'));
    if (bh > 26) box(bx, y + h - bh, bw, esta ? 7 : 4, 3, esta ? '#ffffffcc' : '#ffffff5c');
    c.restore();
    // El aterrizaje: destello en la cima, y anillo solo en la marcada.
    const l = T(u, arranca + sube * .82, .34);
    if (l > 0 && l < 1) {
      c.save(); c.globalAlpha *= (1 - l) * (esta ? .95 : .5);
      box(bx - 4 * l * 6, y + h - bh - 3, bw + 8 * l * 6, 6, 3, esta ? col : '#ffffff');
      if (esta) disk(bx + bw / 2, y + h - bh, 18 + 46 * l, null, col, 4);
      c.restore();
    }
  }
  // El brillo que cruza la fila cuando ya estan todas.
  const sw = T(u, d + .08 + n * paso + sube * .9, .85);
  if (sw > 0 && sw < 1) {
    c.save(); c.beginPath(); c.rect(x - 14, y - 10, w + 28, h + 12); c.clip();
    const bx = x - 140 + (w + 300) * sw;
    const g = c.createLinearGradient(bx - 90, 0, bx + 90, 0);
    g.addColorStop(0, '#ffffff00'); g.addColorStop(.5, '#ffffff26'); g.addColorStop(1, '#ffffff00');
    c.fillStyle = g; c.fillRect(bx - 90, y - 10, 180, h + 12); c.restore();
  }
  return { bw, hueco };
}
function cima(x, y, w, h, alturas, i, hueco = 16) {
  const n = alturas.length, bw = (w - hueco * (n - 1)) / n;
  return [x + i * (bw + hueco) + bw / 2, y + h - h * alturas[i]];
}
// La línea que une las cimas: convierte una fila de barras en una tendencia.
function tendencia(u, d, x, y, w, h, alturas, col, hueco = 16) {
  const pts = alturas.map((_, i) => cima(x, y, w, h, alturas, i, hueco));
  const p = easeOut(T(u, d, .7));
  line(pts.map(([px, py]) => [px, py - 14]), col + 'bb', 4, [], p);
  pts.forEach(([px, py], i) => { if (p > (i + .5) / pts.length) disk(px, py - 14, 6, col); });
}

// ── Pildoras ─────────────────────────────────────────────────────────────────────────────────
const CHIP = {
  'R54:0': { grow: 'left', maxW: 360 }, 'R54:1': { grow: 'right', maxW: 360 },
  'R55:0': { grow: 'left', maxW: 360 }, 'R55:1': { grow: 'right', maxW: 360 },
  'R56:0': { maxW: 430 }, 'R56:1': { grow: 'left', maxW: 330 },
  'R57:0': { maxW: 340 }, 'R57:1': { maxW: 340 },
  'R58:0': { grow: 'left', maxW: 400 }, 'R58:1': { grow: 'right', maxW: 400 },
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

// Cuanto se mueve la foto de cada hueco, por plantilla y clave. Se varia a mano, igual que la
// tabla CHIP: si las diez derivan igual, el conjunto se siente mecanico. R55 es la unica que
// ALEJA en vez de acercar (`zoom` negativo) en la foto del final: la escena se cae, y la camara
// con ella.
const DERIVA = {
  'R54:antes':    { travelX: -10, travelY:  -8, zoom:  .050 },
  'R54:despues':  { travelX:  12, travelY: -11, zoom:  .044 },
  'R55:antes':    { travelX:  11, travelY: -11, zoom:  .042 },
  'R55:despues':  { travelX:  -8, travelY:   6, zoom: -.040 },
  'R56:caso':     { travelX:  10, travelY: -12, zoom:  .050 },
  'R56:detalle':  { travelX:  -9, travelY:  -6, zoom:  .060 },
  'R57:uno':      { travelX: -10, travelY:  -8, zoom:  .050 },
  'R57:otro':     { travelX:  10, travelY:  -8, zoom:  .050 },
  'R58:escena':   { travelX:  17, travelY: -12, zoom:  .034 },
  'R58:detalle':  { travelX:  -8, travelY:  -8, zoom:  .062 },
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
    // LA FOTO NO SE QUEDA QUIETA.
    // `q` es el avance de la ESCENA ENTERA, de 0 a 1 en los tres segundos de diseno, no el de
    // la entrada, que ya se acabo. Es como lo hacen las plantillas instaladas: r01-r28 lleva
    // travelX, travelY y zoom multiplicados por ese mismo avance (de 4 a 24 px de deriva y del
    // 1,6 al 4 % de zoom, medido sobre su motor).
    //
    // Una diferencia a proposito: alli se mueve la capa entera, marco incluido. Aqui se mueve
    // solo la imagen DENTRO del marco, porque el marco esta atado a la composicion -- las guias
    // y las flechas apuntan a donde esta -- y si se desplazara dejarian de apuntarle.
    //
    // La escala de partida cubre el hueco MAS el margen que va a necesitar la deriva. Sin eso,
    // al desplazarse asomaria el gris del fondo por el borde contrario.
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

// La regla fina bajo el título, con su nudo: cose la cabecera con la composición y quita el
// vacío que quedaba entre las dos.
function costura(u, d, col) {
  const p = easeOut(T(u, d, .5));
  line([[110, 548], [970, 548]], '#ffffff2e', 3, [], p);
  if (p > .8) disk(110 + 860 * p, 548, 8, col);
}

// ── Fondo y titulo ───────────────────────────────────────────────────────────────────────────
function background() {
  if (BG) c.drawImage(BG, 0, 0, W, H); else { c.fillStyle = C.bg; c.fillRect(0, 0, W, H); }
}
function header(u, title, accent) {
  const a = easeOut(T(u, .05, .5)), b = easeOut(T(u, .2, .5));
  c.save(); c.globalAlpha *= a; write(title[0], 540, 365 + 22 * (1 - a), 77, '#f4f8fc', { align: 'center', max: 940 }); c.restore();
  c.save(); c.globalAlpha *= b; write(title[1], 540, 464 + 22 * (1 - b), 92, accent, { w: 400, fam: 'Editorial', align: 'center', max: 940 }); c.restore();
}

// ── Las cinco plantillas ─────────────────────────────────────────────────────────────────────
const defs = {

  // R54 · LO QUE VENÍA SUBIENDO.
  // Arriba, el antes pequeño y el después grande, con la flecha de uno a otro. Abajo, el panel
  // con la serie: rejilla, regla de marcas, seis barras y la línea de tendencia sobre sus cimas.
  // Dos guías bajan de cada foto a su barra, así que las dos mitades del cuadro son una sola cosa.
  R54: { col: C.blue, draw(u) {
    const A = [.24, .34, .45, .6, .78, 1.0], BX = 215, BY = 1070, BW = 700, BH = 400, HU = 18;
    costura(u, .3, ACC);
    slotCard(u, .14, 'antes', 110, 600, 250, 230, -.022, { dx: -26, dy: 30, len: .55 });
    slotCard(u, .3, 'despues', 620, 572, 350, 310, .018, { dx: 26, dy: 30, len: .6 });
    escuadras([610, 562, 980, 892], ACC, easeOut(T(u, 1.0, .45)), 52);
    senal([[380, 700], [600, 712]], ACC, T(u, .85, .4), 6);
    panel(u, .55, 100, 1000, 880, 560, ACC);
    const pv = easeOut(T(u, .55, .55));
    if (pv > .5) { rejilla(110, 1010, 860, 540); regla(150, 1090, 380, 6); }
    barras(u, .85, BX, BY, BW, BH, A, ACC, { marcada: 5, paso: .07, hueco: HU });
    tendencia(u, 1.5, BX, BY, BW, BH, A, ACC, HU);
    const [x0, y0] = cima(BX, BY, BW, BH, A, 0, HU), [x5, y5] = cima(BX, BY, BW, BH, A, 5, HU);
    guia([235, 845], [x0, y0 - 26], '#ffffff44', T(u, 1.75, .35));
    guia([795, 900], [x5, y5 - 34], ACC + '99', T(u, 1.9, .35));
    chip(0, u, 1.15, 110, 1600, 340, C.dim, C.bg);
    chip(1, u, 1.3, 630, 1600, 340, ACC);
    pie(u, 2.1, 540, 1760, 900);
  } },

  // R55 · LO QUE SE VINO ABAJO.
  // La foto grande arriba a la izquierda es de cuando estaba en pie. La trama diagonal sobre las
  // barras es lo que se perdió: ocupa el hueco entre la línea de referencia —la altura de la
  // primera— y lo que queda. La foto pequeña, abajo a la derecha, es el final.
  R55: { col: C.orange, draw(u) {
    const A = [1.0, .82, .63, .42, .2], BX = 150, BY = 1080, BW = 540, BH = 420, HU = 16;
    costura(u, .3, ACC);
    slotCard(u, .12, 'antes', 90, 588, 380, 330, -.02, { dx: -30, dy: 30, len: .6 });
    escuadras([80, 578, 480, 928], C.dim, easeOut(T(u, .9, .45)), 48);
    panel(u, .48, 100, 1010, 880, 560, ACC);
    const pv = easeOut(T(u, .48, .55));
    if (pv > .5) { rejilla(110, 1020, 860, 540, 46); regla(128, 1090, 400, 6); }
    barras(u, .8, BX, BY, BW, BH, A, ACC, { marcada: 4, paso: .1, hueco: HU });
    const t0 = BY + BH - BH * A[0];
    const pt = easeOut(T(u, 1.4, .5));
    if (pt > 0) { c.save(); c.globalAlpha *= pt; trama(BX, t0, BW * pt, BH - BH * A[4] - (BH - BH * A[0]), '#ff955f33'); c.restore(); }
    line([[BX - 14, t0], [BX + BW + 14, t0]], '#ffffff66', 3, [12, 14], easeOut(T(u, 1.25, .45)));
    tendencia(u, 1.55, BX, BY, BW, BH, A, ACC, HU);
    const [x4, y4] = cima(BX, BY, BW, BH, A, 4, HU);
    slotCard(u, 1.3, 'despues', 740, 1120, 220, 200, .03, { dy: 26, len: .5 });
    guia([x4, y4 - 24], [748, 1210], ACC + '99', T(u, 1.85, .35));
    chip(0, u, 1.0, 90, 950, 340, C.dim, C.bg);
    chip(1, u, 1.95, 700, 1350, 340, ACC);
    pie(u, 2.15, 540, 1700, 900);
  } },

  // R56 · UNA SE SALE DE LA NORMA.
  // Ocho barras parecidas y una disparada. La banda tramada de abajo es «lo normal», y se ve que
  // la alta la atraviesa. La foto de la excepción cuelga de ella con la flecha; la segunda, más
  // pequeña y al lado, es el detalle de esa misma excepción.
  R56: { col: C.gold, draw(u) {
    const A = [.22, .3, .25, .34, 1.0, .27, .32, .23, .29], BX = 140, BY = 1180, BW = 800, BH = 420, HU = 14;
    costura(u, .3, ACC);
    panel(u, .42, 100, 1120, 880, 540, ACC);
    const pv = easeOut(T(u, .42, .55));
    if (pv > .5) rejilla(110, 1130, 860, 520, 42);
    slotCard(u, .14, 'caso', 300, 590, 360, 330, .014, { dy: 36, len: .58 });
    escuadras([290, 580, 670, 930], ACC, easeOut(T(u, .95, .45)), 50);
    slotCard(u, .32, 'detalle', 720, 660, 230, 210, -.03, { dx: 24, dy: 30, len: .5 });
    guia([715, 760], [668, 760], '#ffffff44', T(u, 1.1, .3));
    barras(u, .75, BX, BY, BW, BH, A, ACC, { marcada: 4, paso: .05, hueco: HU });
    // La banda de «lo normal»: donde caben todas menos una.
    const pn = easeOut(T(u, 1.45, .5));
    if (pn > 0) {
      const yn = BY + BH - BH * .34, hn = BH * .34 - BH * .2;
      c.save(); c.globalAlpha *= pn; trama(BX - 10, yn, (BW + 20) * pn, hn, '#ffffff1f', 22);
      line([[BX - 10, yn], [BX - 10 + (BW + 20) * pn, yn]], '#ffffff55', 3, [10, 12]); c.restore();
    }
    const [tx, ty] = cima(BX, BY, BW, BH, A, 4, HU);
    senal([[480, 945], [tx, ty - 34]], ACC, T(u, 1.7, .45));
    A.forEach((_, i) => { if (i !== 4) pepitas(cima(BX, BY, BW, BH, A, i, HU)[0] - 11, BY + BH + 36, 2, '#ffffff3a', easeOut(T(u, 1.6 + i * .02, .3))); });
    chip(0, u, 1.0, 325, 985, 430, ACC);
    chip(1, u, 2.0, 110, 1700, 330, C.dim, C.bg);
    pie(u, 2.2, 540, 1830, 900);
  } },

  // R57 · DOS FICHAS ENFRENTADAS.
  // Cada opción es una ficha completa —su panel, su foto, su columna y sus puntos— y no dos
  // trozos sueltos. El divisor del centro con su nudo dice que son alternativas; la flecha, que
  // la de la derecha pesa más. Entran casi a la vez, porque comparar no es una secuencia.
  R57: { col: C.teal, draw(u) {
    // La columna arranca justo debajo de la foto y llega al suelo de la ficha: antes empezaba
    // a media altura y dejaba una franja muerta en el centro de las dos.
    const A = [.62, 1.0], BY = 1010, BH = 520;
    costura(u, .3, ACC);
    const col = [C.dim, ACC], px = [80, 560];
    for (let i = 0; i < 2; i++) {
      panel(u, .14 + i * .1, px[i], 600, 440, 1000, col[i], { r: 32 });
      const pv = easeOut(T(u, .14 + i * .1, .55));
      if (pv > .5) { rejilla(px[i] + 10, 610, 420, 980, 44); regla(px[i] + 42, BY, BH, 4, '#ffffff44', 16); }
      slotCard(u, .34 + i * .12, i ? 'otro' : 'uno', px[i] + 60, 650, 320, 290, i ? .016 : -.016, { dy: 30, len: .55 });
      line([[px[i] + 40, 968], [px[i] + 400, 968]], '#ffffff2a', 3, [9, 11], easeOut(T(u, .8, .4)));
      const bx = px[i] + 145, bw = 150, bh = BH * A[i];
      const pb = easeOut(T(u, .95 + i * .08, .55));
      if (pb > 0) {
        c.save(); c.globalAlpha *= Math.min(1, pb * 1.4);
        box(bx, BY + BH - bh * pb, bw, bh * pb, 16, i ? ACC : '#4a5a62');
        if (i) box(bx, BY + BH - bh * pb, bw, 7, 4, '#ffffffcc');
        c.restore();
      }
      line([[px[i] + 40, BY + BH], [px[i] + 400, BY + BH]], '#ffffff44', 4, [], easeOut(T(u, .95, .4)));
      pepitas(px[i] + 145, BY + BH + 44, i ? 4 : 2, col[i], easeOut(T(u, 1.5 + i * .1, .4)), 28);
      chip(i, u, 1.15 + i * .12, px[i] + 50, 1700, 340, col[i], C.bg);
    }
    // El divisor: dos alternativas, no una secuencia.
    const pd = easeOut(T(u, .6, .5));
    line([[540, 620], [540, 620 + 960 * pd]], '#ffffff26', 3, [14, 16]);
    if (pd > .9) disk(540, 1100, 10, '#ffffff66');
    senal([[300, 1240], [540, 1190], [780, 1070]], ACC, T(u, 1.75, .5), 6);
    pie(u, 2.2, 540, 1830, 900);
  } },

  // R58 · LA TENDENCIA, SOBRE LA ESCENA.
  // La foto es el panel: la serie va encima, en una banda oscura pegada a su borde de abajo, con
  // su regla y su línea de tendencia. No hay que relacionar dos cosas porque ya están en la
  // misma. La foto pequeña de arriba a la derecha es el detalle, y la guía la ata a la barra alta.
  R58: { col: C.orange, draw(u) {
    const A = [.28, .44, .36, .64, .92], BX = 180, BY = 1080, BW = 700, BH = 300, HU = 20;
    costura(u, .3, ACC);
    slotCard(u, .12, 'escena', 70, 600, 940, 840, 0, { dy: 44, len: .65, margen: 18 });
    escuadras([60, 590, 1020, 1450], ACC, easeOut(T(u, 1.1, .45)), 58);
    const p = easeOut(T(u, .62, .5));
    if (p > 0) { c.save(); c.globalAlpha *= p; box(88, 1020, 904, 412, 22, 'rgba(7,10,12,.9)'); c.restore(); }
    if (p > .6) regla(130, 1080, 300, 4, '#ffffff66', 18);
    barras(u, .78, BX, BY, BW, BH, A, ACC, { marcada: 4, paso: .07, hueco: HU, gris: '#7e8e97' });
    tendencia(u, 1.35, BX, BY, BW, BH, A, ACC, HU);
    slotCard(u, .32, 'detalle', 760, 640, 230, 210, .028, { dx: 26, dy: 26, len: .5 });
    const [tx, ty] = cima(BX, BY, BW, BH, A, 4, HU);
    guia([870, 752], [900, 980], ACC + '88', T(u, 1.25, .35));
    senal([[tx + 16, 1560], [tx, ty - 28]], ACC, T(u, 1.75, .5));
    chip(0, u, 1.5, 110, 1480, 400, ACC);
    chip(1, u, 1.65, 580, 1480, 400, C.dim, C.bg);
    pie(u, 2.2, 540, 1790, 900);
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
