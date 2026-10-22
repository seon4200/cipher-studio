// R29–R48 · Veinte estructuras narrativas animadas para Cipher (familia R).
//
// Motor para render.cjs, con la misma interfaz que r01-r28:
//   window.configure(cfg) -> meta      window.renderAt(t)      window.ready
//
// CONTRATO CON CIPHER (ver docs/brief-codex-plantillas.md):
//   · Todo texto variable sale de `title` (2 lineas) y `labels` (rotulos). Nada mas se escribe.
//   · Todo lo que lleva significado visual es un hueco de imagen (`images.<clave>`), reemplazable.
//     No hay objetos ni fotos fijas: los adornos son geometria abstracta.
//   · Un rotulo vacio NO dibuja su pildora; un hueco sin imagen dibuja un marco neutro.
//   · La animacion se disena sobre DESIGN segundos y se escala a la duracion pedida (1-15 s),
//     asi que entra y termina entera a 1,33 s igual que a 6 s. El ultimo tramo queda quieto.
//
// Diseno visual: bocetos estaticos aprobados R29-R48 (composicion, paleta y tipografia).

const main = document.getElementById('c');
let c = main.getContext('2d');
const W = 1080, H = 1920, DESIGN = 3;
// Paleta de las demas plantillas de Cipher: negro, blanco y tres acentos vivos. Nada de verdes
// apagados, marrones ni papel crema: las zonas son CRISTAL neutro y el color va en su contorno
// (un tinte translucido del acento sobre el negro se lee verde oscuro o marron).
const C = { bg: '#0a0b0b', ink: '#171d21', panel: '#161c20', panel2: '#1f272c', white: '#fffefa', dim: '#8d9aa0',
  blue: '#55b7ff', orange: '#ff955f', teal: '#41debc', gold: '#eebd44', line: '#5d6b72', paper: '#fffefa',
  glass: 'rgba(255,255,255,.07)' };

// ── Tiempo ───────────────────────────────────────────────────────────────────────────────────
const clamp = x => Math.max(0, Math.min(1, x));
const easeOut = x => 1 - Math.pow(1 - clamp(x), 3);
const easeInOut = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const back = x => { x = clamp(x); return 1 + 2.5 * Math.pow(x - 1, 3) + 1.5 * Math.pow(x - 1, 2); };
// Progreso lineal 0..1 de un elemento que empieza en `d` y dura `len` (en segundos de diseno).
const T = (u, d, len = .5) => clamp((u - d) / len);

// ── Estado de la escena en curso ─────────────────────────────────────────────────────────────
let SC = null;            // la escena (titulo, rotulos, imagenes)
let IMG = {};             // clave de hueco -> Image cargada (o null si el hueco esta vacio)
let BG = null;            // imagen de fondo de la configuracion
const lab = i => String((SC && SC.labels && SC.labels[i]) || '').trim();

// -- Iconos -----------------------------------------------------------------------------------
// POR QUE. Estas plantillas no llevan hueco de foto, y no deben llevarlo: hablan de IDEAS (una
// regla, un cuello de botella, dos fuerzas tirando), y de una idea no hay fotografia. Buscarla
// produce relleno. Pero sin nada propio del tema dibujan siempre la misma geometria, hable el
// guion de lo que hable, y eso es lo que se ve generico.
//
// Una ranura de icono NO abre un hueco nuevo en la composicion: ocupa un sitio que YA se dibujaba
// -- una estrella generica, un disco, un rectangulo vacio -- o un espacio muerto medido. Sin
// icono se pinta lo de siempre, asi que una escena sin `icons` sale EXACTAMENTE igual que antes.
//
// `ICONOS`, `dibujarIcono` y `Path2D` los inyecta render.cjs. Si faltan (motor viejo, o un
// renderer de otro paquete) no se dibuja icono y cada plantilla cae en su geometria de siempre.
const CAT = (typeof ICONOS !== 'undefined' && ICONOS) || {};
const PINTA = typeof dibujarIcono === 'function' ? dibujarIcono : null;
const P2D = typeof Path2D !== 'undefined' ? Path2D : null;

// Dibuja el icono de la ranura `k` CENTRADO en (x, y), de `lado` px. Devuelve false cuando no hay
// nada que dibujar -- ranura vacia, nombre fuera del catalogo o motor sin soporte -- y entonces
// quien llama pinta lo suyo: `icon(...) || disk(...)`.
function icon(k, x, y, lado, col, o = {}) {
  if (!PINTA || !P2D) return false;
  const n = String((SC && SC.icons && SC.icons[k]) || '').trim();
  if (!n) return false;
  return PINTA(c, P2D, CAT, n, x - lado / 2, y - lado / 2, lado, { color: col, grosor: o.grosor ?? 1.8 });
}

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
function star(x, y, r, col = C.orange) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const q = i % 2 ? r * .42 : r, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  c.closePath(); c.fillStyle = col; c.fill();
}
function dot(x, y, col = C.teal, r = 12) { disk(x, y, r, col); disk(x, y, r + 10, null, col + '77', 2); }
function hatch(x, y, w, h, col = C.line) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  for (let i = -h; i < w + h; i += 26) line([[x + i, y], [x + i + h, y + h]], col, 2);
  c.restore();
}
function write(s, x, y, size, col, o = {}) {
  const { w = 700, fam = 'Sans', align = 'left', max = 900, min = 18 } = o;
  c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic';
  let z = size; c.font = `${w} ${z}px ${fam}`;
  while (z > min && c.measureText(String(s)).width > max) { z -= 2; c.font = `${w} ${z}px ${fam}`; }
  c.fillText(String(s), x, y);
}

// Una linea que se DIBUJA: `p` (0..1) es la fraccion del recorrido ya trazada.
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
function arrow(points, col = C.teal, w = 6, p = 1) {
  if (p <= 0) return;
  line(points, col, w, [], p);
  if (p < .12) return;
  const pts = upTo(points, p), a = pts[pts.length - 2], b = pts[pts.length - 1], v = Math.atan2(b[1] - a[1], b[0] - a[0]);
  line([[b[0] - 23 * Math.cos(v - .5), b[1] - 23 * Math.sin(v - .5)], b, [b[0] - 23 * Math.cos(v + .5), b[1] - 23 * Math.sin(v + .5)]], col, w);
}
function arc(x, y, r, a, b, col = C.teal, w = 6, p = 1) {
  if (p <= 0) return;
  c.beginPath(); c.arc(x, y, r, a, a + (b - a) * p); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.stroke();
}

// Entrada de un elemento: aparece con fundido, un pequeno desplazamiento y un ligero crecimiento.
function pop(u, d, fn, o = {}) {
  const p = easeOut(T(u, d, o.len ?? .5)); if (p <= 0) return;
  const s0 = o.from ?? .9, s = s0 + (1 - s0) * p, ox = o.x ?? 0, oy = o.y ?? 0;
  c.save(); c.globalAlpha *= p;
  c.translate(ox + (o.dx ?? 0) * (1 - p), oy + (o.dy ?? 22) * (1 - p)); c.scale(s, s); c.translate(-ox, -oy);
  fn(p); c.restore();
}

// Como puede CRECER cada pildora cuando el rotulo del director es mas largo que el de muestra.
// Por defecto crece desde el centro hasta 400 px; aqui las que tienen vecinos o van dentro de
// una caja: `grow: 'left'` fija el borde izquierdo, `'right'` el derecho, `maxW` es el tope y
// `local` indica que se dibuja dentro de una tarjeta girada (coordenadas locales, sin limites de lienzo).
const CHIP = {
  'R29:0': { grow: 'left', maxW: 330 }, 'R29:1': { maxW: 330, local: true },
  'R30:0': { maxW: 320 }, 'R30:1': { grow: 'left', maxW: 300 }, 'R30:2': { grow: 'left', maxW: 300 },
  'R33:2': { grow: 'right', maxW: 300 },
  'R34:0': { grow: 'left', maxW: 330, local: true }, 'R34:1': { grow: 'left', maxW: 330, local: true }, 'R34:2': { grow: 'left', maxW: 330, local: true },
  'R35:0': { grow: 'left', maxW: 232 }, 'R35:2': { grow: 'left', maxW: 220 }, 'R35:3': { grow: 'left', maxW: 220 },
  'R36:2': { grow: 'right', maxW: 300 },
  'R37:1': { grow: 'right', maxW: 250 },
  'R38:2': { grow: 'left', maxW: 290 },
  'R39:2': { grow: 'right', maxW: 350 },
  'R40:0': { grow: 'left', maxW: 255 }, 'R40:1': { grow: 'left', maxW: 255 }, 'R40:2': { grow: 'left', maxW: 255 },
  'R41:0': { grow: 'left', maxW: 330 },
  'R42:0': { grow: 'left', maxW: 330 }, 'R42:1': { grow: 'left', maxW: 320 },
  'R43:2': { grow: 'right', maxW: 330 },
  'R44:1': { grow: 'right', maxW: 400 },
  'R45:2': { grow: 'right', maxW: 340 },
  'R46:1': { grow: 'right', maxW: 400 },
  'R47:2': { grow: 'right', maxW: 340 },
  'R48:0': { maxW: 226, local: true }, 'R48:1': { maxW: 226, local: true }, 'R48:2': { maxW: 226, local: true },
};

// Pildora con un rotulo. Sin texto NO se dibuja (una pildora vacia parece un error). Si el rotulo
// no cabe en la pildora de muestra, esta crece segun `CHIP`; solo si aun asi no cabe se encoge el texto.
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

// Hueco de imagen: tarjeta con marco. Con imagen la recorta dentro; sin ella muestra un marco
// neutro con un icono generico, que se ve intencional y no como un agujero.
function slotCard(u, d, key, x, y, w, h, angle = 0, o = {}) {
  const p = easeOut(T(u, d, o.len ?? .6)); if (p <= 0) return;
  c.save(); c.globalAlpha *= p;
  c.translate(x + w / 2 + (o.dx ?? 0) * (1 - p), y + h / 2 + (o.dy ?? 40) * (1 - p));
  c.rotate(angle + (o.spin ?? 0) * (1 - p)); const s = .92 + .08 * p; c.scale(s, s);
  c.shadowColor = '#03090cb5'; c.shadowBlur = 35; c.shadowOffsetY = 22; box(-w / 2, -h / 2, w, h, 26, C.paper);
  c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
  const ix = -w / 2 + 15, iy = -h / 2 + 15, iw = w - 30, ih = h - 30;
  c.save(); c.beginPath(); c.roundRect(ix, iy, iw, ih, 15); c.clip();
  const im = IMG[key];
  if (im) {
    c.fillStyle = '#c9d0d4'; c.fillRect(ix, iy, iw, ih);
    const mode = (SC.fit && SC.fit[key]) || 'cover';
    const k = mode === 'contain' ? Math.min(iw / im.width, ih / im.height) : Math.max(iw / im.width, ih / im.height);
    c.drawImage(im, ix + (iw - im.width * k) / 2, iy + (ih - im.height * k) / 2, im.width * k, im.height * k);
  } else {
    c.fillStyle = '#c9d0d4'; c.fillRect(ix, iy, iw, ih);
    c.fillStyle = '#e9eef0'; c.beginPath(); c.arc(ix + iw * .72, iy + ih * .3, Math.min(iw, ih) * .09, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(ix, iy + ih); c.lineTo(ix + iw * .3, iy + ih * .55); c.lineTo(ix + iw * .5, iy + ih * .8);
    c.lineTo(ix + iw * .72, iy + ih * .5); c.lineTo(ix + iw, iy + ih); c.closePath(); c.fill();
  }
  c.restore(); c.restore();
}

// ── Fondo y titulo (comunes a las 20) ────────────────────────────────────────────────────────
// El fondo es el MISMO fichero que usan las demas plantillas (`background` de la configuracion,
// `assets/fondo-negro.png`), estirado al lienzo igual que en r01-r28. Si faltara, negro liso.
function background() {
  if (BG) c.drawImage(BG, 0, 0, W, H); else { c.fillStyle = C.bg; c.fillRect(0, 0, W, H); }
}
// Titulo centrado en dos lineas, en el mismo sitio y con los mismos tamanos que las demas.
function header(u, title, accent) {
  const a = easeOut(T(u, .05, .5)), b = easeOut(T(u, .2, .5));
  c.save(); c.globalAlpha *= a; write(title[0], 540, 365 + 22 * (1 - a), 77, '#f4f8fc', { align: 'center', max: 940 }); c.restore();
  c.save(); c.globalAlpha *= b; write(title[1], 540, 464 + 22 * (1 - b), 92, accent, { w: 400, fam: 'Editorial', align: 'center', max: 940 }); c.restore();
}

// ── Las veinte plantillas ────────────────────────────────────────────────────────────────────
// `col` es el acento por defecto. Los numeros de `chip(i, ...)` son posiciones en `labels`.
const defs = {
  R29: { col: C.teal, draw(u) {                       // regla y excepcion
    pop(u, .1, () => { box(115, 655, 850, 560, 32, C.panel, '#ffffff55', 3); box(147, 688, 786, 495, 20, C.glass); }, { x: 540, y: 935, from: .94, dy: 30, len: .6 });
    chip(0, u, .4, 165, 730, 205, C.teal);
    pop(u, .6, () => icon('regla', 872, 764, 104, C.teal, { grosor: 1.7 }), { x: 872, y: 764, from: .6, dy: 0, len: .5 });
    line([[193, 860], [826, 860]], C.teal, 12, [], T(u, .5, .55));
    line([[193, 935], [826, 935]], '#ffffff59', 9, [], T(u, .65, .55));
    line([[193, 1010], [660, 1010]], '#ffffff59', 9, [], T(u, .8, .5));
    const e = back(T(u, 1.0, .75));
    if (e > 0) {
      c.save(); c.globalAlpha *= clamp(T(u, 1.0, .3)); c.translate(680 + (1 - e) * 260, 1190 + (1 - e) * 90); c.rotate(-.105 - (1 - e) * .5);
      box(-230, -102, 460, 222, 24, C.paper); chip(1, u, 1.5, -188, -69, 258, C.orange);
      pop(u, 1.65, () => icon('excepcion', 145, 33, 88, C.orange) || star(145, 33, 45, C.orange), { x: 145, y: 33, from: .3, dy: 0 }); c.restore();
    }
    line([[620, 1140], [535, 1280], [475, 1400]], C.orange, 7, [], T(u, 1.75, .5));
    pop(u, 2.2, () => disk(475, 1400, 14, C.orange), { x: 475, y: 1400, from: .2, dy: 0, len: .3 });
  } },
  R30: { col: C.blue, draw(u) {                       // bifurcacion por condicion
    pop(u, .1, () => box(366, 645, 348, 255, 24, C.glass, C.blue, 4), { x: 540, y: 772, dy: 26 });
    chip(0, u, .35, 425, 719, 233, C.blue);
    pop(u, .5, () => disk(540, 845, 13, C.white), { x: 540, y: 845, from: .3, dy: 0, len: .3 });
    arrow([[540, 900], [540, 990], [300, 990], [300, 1095]], C.teal, 8, T(u, .8, .85));
    arrow([[540, 990], [795, 990], [795, 1095]], C.orange, 8, T(u, 1.0, .8));
    pop(u, 1.5, () => box(125, 1098, 356, 367, 25, C.panel, C.teal, 3), { x: 303, y: 1280 });
    pop(u, 1.7, () => box(600, 1098, 355, 367, 25, C.panel, C.orange, 3), { x: 777, y: 1280 });
    chip(1, u, 1.75, 153, 1136, 125, C.teal); chip(2, u, 1.95, 630, 1136, 126, C.orange);
    pop(u, 1.9, () => icon('si', 303, 1243, 88, C.teal), { x: 303, y: 1243, from: .6, dy: 0, len: .45 });
    pop(u, 2.1, () => icon('no', 777, 1243, 88, C.orange), { x: 777, y: 1243, from: .6, dy: 0, len: .45 });
    [[188, 1300, C.teal, 1.95], [662, 1300, C.orange, 2.15]].forEach(([x, y, col, d]) => {
      line([[x, y], [x + 210, y]], col, 8, [], T(u, d, .35)); line([[x, y + 47], [x + 143, y + 47]], C.line, 7, [], T(u, d + .12, .35));
    });
  } },
  R31: { col: C.gold, draw(u) {                       // lo visible y lo oculto
    slotCard(u, .1, 'visible', 190, 650, 700, 580, -.035, { dy: -60 });
    chip(0, u, .55, 196, 735, 210, C.white);
    pop(u, .85, () => { box(146, 1188, 790, 278, 26, C.panel, C.gold, 3); hatch(165, 1207, 750, 230, '#ffffff26'); }, { x: 540, y: 1327, from: .96, dy: 50, len: .6 });
    line([[155, 1179], [940, 1179]], C.orange, 14, [], T(u, .75, .5));
    for (let i = 0; i < 5; i++) pop(u, 1.3 + i * .17, () => disk(280 + i * 130, 1350, 18, i % 2 ? C.teal : C.gold), { x: 280 + i * 130, y: 1350, from: .2, dy: 0, len: .3 });
    line([[280, 1350], [800, 1350]], '#ffffff66', 5, [], T(u, 1.3, .9));
    chip(1, u, 1.95, 560, 1270, 250, C.gold);
  } },
  R32: { col: C.teal, draw(u) {                       // resultado diferido
    slotCard(u, .1, 'ahora', 110, 776, 350, 360, -.065, { dx: -60, dy: 20 });
    chip(0, u, .55, 140, 1194, 187, C.blue);
    pop(u, .4, () => dot(310, 1390, C.blue), { x: 310, y: 1390, from: .3, dy: 0, len: .3 });
    arrow([[384, 1320], [515, 1435], [710, 1420], [850, 1370]], C.teal, 9, T(u, 1.0, .95));
    slotCard(u, 1.3, 'despues', 625, 810, 340, 430, .065, { dx: 60, dy: 20 });
    chip(1, u, 1.85, 610, 1280, 350, C.teal);
    pop(u, 2.0, () => dot(845, 1370, C.teal), { x: 845, y: 1370, from: .3, dy: 0, len: .3 });
    pop(u, .7, () => disk(550, 950, 86, C.panel, C.orange, 5), { x: 550, y: 950, from: .6, dy: 0 });
    if (T(u, .7, .5) > 0) {
      const e = easeOut(T(u, .9, 1.7)), am = -Math.PI / 2 - (1 - e) * 3 * Math.PI, ah = Math.atan2(20, 40) - (1 - e) * Math.PI / 2;
      line([[550, 950], [550 + Math.cos(am) * 53, 950 + Math.sin(am) * 53]], C.white, 7);
      line([[550, 950], [550 + Math.cos(ah) * 44.7, 950 + Math.sin(ah) * 44.7]], C.orange, 7);
    }
  } },
  R33: { col: C.orange, draw(u) {                     // cuello de botella
    chip(0, u, .2, 145, 665, 194, C.blue);
    for (let i = 0; i < 4; i++) {
      const y = 785 + i * 134, d = .15 + i * .15;
      pop(u, d, () => { box(145, y, 330, 87, 16, i % 2 ? C.panel2 : '#2a343a'); icon('entra', 198, y + 43, 52, C.dim, { grosor: 2.1 }); }, { x: 310, y: y + 43, dx: -80, dy: 0 });
      line([[475, y + 44], [565, 1115]], i % 2 ? C.blue : C.teal, 6, [], T(u, d + .3, .55));
    }
    pop(u, .9, () => { box(548, 953, 95, 330, 20, C.orange); hatch(556, 970, 80, 290, '#ffe2b0'); }, { x: 595, y: 1118, from: .6, dy: 0 });
    chip(1, u, 1.2, 505, 1340, 195, C.orange);
    arrow([[646, 1116], [793, 1116], [860, 1027]], C.orange, 9, T(u, 1.5, .7));
    chip(2, u, 2.0, 761, 920, 201, C.teal);
  } },
  R34: { col: C.gold, draw(u) {                       // carga acumulada
    const widths = [710, 750, 790, 825], ys = [750, 875, 1000, 1125];
    ys.forEach((y, i) => {
      const d = .2 + i * .45, p = easeOut(T(u, d, .55)); if (p <= 0) return;
      c.save(); c.globalAlpha *= p; c.translate(540, y + 108 - (1 - p) * 170); c.rotate((i - 1.4) * .035);
      box(-widths[i] / 2, -65, widths[i], 190, 22, i % 2 ? '#dfe6ea' : C.paper);
      chip(i % 3, u, d + .25, -widths[i] / 2 + 35, -25, 250, i % 2 ? C.teal : C.gold);
      icon('carga', widths[i] / 2 - 88, 6, 74, '#39474e', { grosor: 1.9 });
      line([[-widths[i] / 2 + 36, 80], [widths[i] / 2 - 38, 80]], '#7d8a90', 7, [], T(u, d + .2, .4)); c.restore();
    });
    arc(540, 1185, 360, .15, 2.95, C.orange, 8, T(u, 1.8, .7));
    arrow([[340, 1455], [540, 1535], [745, 1460]], C.orange, 8, T(u, 2.2, .5));
  } },
  R35: { col: C.blue, draw(u) {                       // interrupciones del foco
    pop(u, .1, () => box(104, 811, 260, 448, 28, C.panel2, C.blue, 3), { x: 234, y: 1035 });
    pop(u, .3, () => { disk(332, 1035, 81, C.panel, C.white, 5); icon('foco', 332, 1035, 70, C.teal, { grosor: 2.1 }) || disk(332, 1035, 29, C.teal); }, { x: 332, y: 1035, from: .6, dy: 0 });
    chip(0, u, .45, 132, 1180, 190, C.blue);
    c.save(); c.beginPath(); c.rect(360, 700, 520 * easeOut(T(u, .6, .9)), 700); c.clip();
    const beam = c.createLinearGradient(360, 1000, 860, 1000); beam.addColorStop(0, '#41debc8c'); beam.addColorStop(1, '#41debc00');
    c.fillStyle = beam; c.beginPath(); c.moveTo(362, 974); c.lineTo(860, 738); c.lineTo(860, 1300); c.lineTo(362, 1095); c.closePath(); c.fill(); c.restore();
    arrow([[367, 1035], [600, 1035], [820, 1035]], C.teal, 11, T(u, .7, .9));
    pop(u, 1.4, () => { disk(847, 1035, 96, null, C.teal, 7); icon('meta', 847, 1035, 96, C.teal) || star(847, 1035, 51, C.teal); }, { x: 847, y: 1035, from: .6, dy: 0 });
    chip(1, u, 1.5, 742, 1165, 180, C.teal);
    [[465, 681, 859, 1.7, 2], [606, 1264, 1264, 2.05, 3]].forEach(([x, y, edge, d, ci]) => {
      pop(u, d, () => { box(x, y, 254, 178, 20, C.paper); icon('interrupcion', x + 49, y + 54, 54, C.orange, { grosor: 2.1 }) || box(x + 24, y + 29, 51, 51, 12, C.orange);
        line([[x + 98, y + 52], [x + 219, y + 52]], '#4a5860', 9); line([[x + 98, y + 94], [x + 184, y + 94]], '#8d9aa0', 7); }, { x: x + 127, y: y + 89 });
      arrow([[550, 1032], [x + 127, edge]], C.orange, 6, T(u, d + .2, .45)); chip(ci, u, d + .35, x + 24, ci === 2 ? 805 : 1385, 202, C.orange);
    });
  } },
  R36: { col: C.teal, draw(u) {                       // correccion de rumbo
    line([[170, 1420], [865, 785]], C.dim, 6, [17, 18], T(u, .1, .6));
    pop(u, .6, () => { disk(865, 785, 54, null, C.teal, 8); icon('meta', 865, 785, 58, C.teal, { grosor: 2.1 }) || disk(865, 785, 12, C.teal); }, { x: 865, y: 785, from: .5, dy: 0 });
    chip(2, u, .75, 806, 675, 164, C.blue);
    line([[170, 1420], [320, 1320], [480, 1400], [665, 1285]], C.orange, 13, [], T(u, .8, .8));
    pop(u, 1.5, () => dot(665, 1285, C.orange, 18), { x: 665, y: 1285, from: .3, dy: 0, len: .3 });
    chip(0, u, 1.55, 284, 1450, 202, C.orange);
    arrow([[665, 1285], [590, 1080], [715, 930], [865, 785]], C.teal, 13, T(u, 1.75, .7));
    chip(1, u, 2.15, 560, 1060, 294, C.teal);
  } },
  R37: { col: C.orange, draw(u) {                     // intercambio de prioridades
    pop(u, .1, () => box(130, 740, 820, 655, 30, C.panel, '#ffffff55', 3), { x: 540, y: 1067, from: .95, dy: 30 });
    pop(u, .35, () => box(155, 768, 565, 600, 18, C.glass, '#41debc99', 3), { x: 437, y: 1068, dx: -40, dy: 0 });
    pop(u, .5, () => box(731, 768, 191, 600, 18, C.glass, '#ff955f99', 3), { x: 826, y: 1068, dx: 40, dy: 0 });
    line([[720, 765], [720, 1375]], C.white, 10, [], T(u, .75, .55));
    slotCard(u, .95, 'prioridad', 228, 858, 405, 370, -.04, { dx: -40, dy: 30 });
    chip(0, u, 1.5, 248, 1275, 296, C.teal); chip(1, u, 1.7, 754, 1010, 150, C.orange);
    arrow([[720, 1478], [500, 1478]], C.orange, 9, T(u, 1.9, .5));
    arrow([[730, 1515], [920, 1515]], C.teal, 9, T(u, 2.1, .5));
  } },
  R38: { col: C.blue, draw(u) {                       // barrera protectora
    pop(u, .1, () => box(555, 812, 375, 480, 25, C.glass, '#41debc99', 3), { x: 742, y: 1052, dx: 50, dy: 0 });
    slotCard(u, .4, 'esencial', 610, 860, 265, 342, 0, { dy: 30 });
    chip(2, u, .8, 633, 1240, 213, C.teal);
    for (let i = 0; i < 3; i++) {
      const p = easeOut(T(u, 1.0 + i * .18, .5)), x = 430 + i * 38, y = 738 + i * 48, h = 640 - i * 96;
      if (p > 0) { box(x, y + h * (1 - p), 52, h * p, 18, C.blue); line([[x, y + h * (1 - p)], [x + 52, y + h]], '#d2edff87', 3); }
    }
    chip(0, u, 1.6, 130, 700, 199, C.orange);
    arrow([[135, 930], [320, 930], [385, 1000]], C.orange, 8, T(u, 1.7, .6));
    arrow([[135, 1200], [315, 1200], [385, 1150]], C.orange, 8, T(u, 1.9, .6));
    pop(u, 2.3, () => star(375, 1070, 50, C.orange), { x: 375, y: 1070, from: .3, dy: 0, len: .4 });
    chip(1, u, 1.4, 384, 1435, 246, C.blue);
  } },
  R39: { col: C.gold, draw(u) {                       // efecto domino
    const pts = [[185, 1150, -.28], [350, 1112, -.18], [518, 1076, -.10], [687, 1050, -.04], [848, 1035, 0]];
    chip(0, u, .3, 115, 650, 190, C.gold);
    pts.forEach(([x, y, a], i) => {
      const fall = easeInOut(T(u, .45 + i * .38, .55));
      pop(u, .05 + i * .08, () => {
        c.save(); c.translate(x, y); c.rotate(a * fall);
        box(-65, -230, 130, 410, 20, i === 0 ? C.gold : i % 2 ? C.teal : C.blue);
        if (i || !icon('inicio', 0, -100, 74, C.bg, { grosor: 2.3 })) disk(0, -100, 22, C.bg);
        disk(0, 25, 22, C.bg); c.restore();
      }, { x, y, from: .85, dy: 30, len: .35 });
      if (i) arrow([[pts[i - 1][0] + 72, pts[i - 1][1] - 90], [x - 80, y - 85]], C.white, 4, T(u, .6 + i * .38, .3));
    });
    chip(1, u, 1.9, 393, 1425, 209, C.blue); chip(2, u, 2.25, 748, 1440, 210, C.teal);
  } },
  R40: { col: C.teal, draw(u) {                       // requisitos de entrada
    pop(u, .1, () => { box(555, 705, 363, 740, 180, C.panel2, C.teal, 6); box(595, 749, 285, 645, 145, '#0f1417'); icon('destino', 735, 1071, 176, C.teal, { grosor: 1.5 }); disk(857, 1073, 12, C.gold); }, { x: 736, y: 1075, from: .94, dy: 30, len: .6 });
    [[190, 800], [190, 1030], [190, 1260]].forEach(([x, y], i) => {
      const d = .4 + i * .3;
      pop(u, d, () => { box(x, y, 300, 145, 18, C.paper); disk(493, y + 74, 14, C.white); }, { x: x + 150, y: y + 72, dx: -110, dy: 0 });
      chip(i, u, d + .25, x + 22, y + 42, 255, i === 1 ? C.blue : C.gold);
      line([[508, y + 74], [555, y + 74]], C.teal, 5, [], T(u, d + .35, .3));
    });
    arrow([[660, 1515], [795, 1515], [795, 1437]], C.teal, 7, T(u, 1.9, .6));
  } },
  R41: { col: C.orange, draw(u) {                     // urgente frente a importante
    pop(u, .1, () => { c.beginPath(); c.moveTo(120, 680); c.lineTo(600, 680); c.lineTo(460, 1440); c.lineTo(120, 1440); c.closePath(); c.fillStyle = C.glass; c.fill(); c.strokeStyle = '#ff955f99'; c.lineWidth = 3; c.stroke(); }, { x: 290, y: 1060, dx: -90, dy: 0, from: .96 });
    pop(u, .25, () => { c.beginPath(); c.moveTo(610, 680); c.lineTo(960, 680); c.lineTo(960, 1440); c.lineTo(470, 1440); c.closePath(); c.fillStyle = C.glass; c.fill(); c.strokeStyle = '#41debc99'; c.lineWidth = 3; c.stroke(); }, { x: 780, y: 1060, dx: 90, dy: 0, from: .96 });
    slotCard(u, .6, 'urgente', 153, 834, 330, 390, -.04, { dx: -40, dy: 30 });
    pop(u, .9, () => disk(780, 985, 167, null, C.teal, 7), { x: 780, y: 985, from: .7, dy: 0, len: .5 });
    if (T(u, .9, .4) > 0) {
      const e = easeOut(T(u, 1.1, 1.0)), th = Math.atan2(-111, 80) - (1 - e) * 1.75 * Math.PI;
      line([[780, 985], [780 + Math.cos(th) * 137, 985 + Math.sin(th) * 137]], C.teal, 13);
    }
    pop(u, 2.15, () => star(865, 868, 29, C.gold), { x: 865, y: 868, from: .3, dy: 0, len: .4 });
    chip(0, u, 1.3, 148, 1308, 255, C.orange); chip(1, u, 1.5, 591, 1310, 345, C.teal);
  } },
  R42: { col: C.blue, draw(u) {                       // traspaso de responsabilidad
    pop(u, .1, () => box(110, 745, 385, 622, 26, C.glass, '#41debc99', 3), { x: 302, y: 1056, dx: -70, dy: 0, from: .96 });
    pop(u, .2, () => box(585, 745, 385, 622, 26, C.glass, '#55b7ff99', 3), { x: 777, y: 1056, dx: 70, dy: 0, from: .96 });
    pop(u, .35, () => icon('origen', 302, 898, 126, C.teal, { grosor: 1.6 }), { x: 302, y: 898, from: .6, dy: 0, len: .5 });
    pop(u, .5, () => icon('relevo', 777, 898, 126, C.blue, { grosor: 1.6 }), { x: 777, y: 898, from: .6, dy: 0, len: .5 });
    [[146, 1050, 1, C.teal], [938, 1050, -1, C.blue]].forEach(([x, y, flip, col], i) => {
      const e = easeOut(T(u, .5 + i * .1, .7)); if (e <= 0) return;
      c.save(); c.translate(x, y); c.scale(flip * (.35 + .65 * e), 1); box(0, 0, 320, 85, 43, col); disk(270, 5, 38, col); c.restore();
    });
    const m = easeInOut(T(u, 1.0, .9)), bx = 380 + (540 - 380) * m, by = 1054 - Math.sin(m * Math.PI) * 60;
    if (T(u, .9, .3) > 0) { c.save(); c.globalAlpha *= clamp(T(u, .9, .3)); c.translate(bx, by); c.rotate(-.2 + .28 * m); box(-138, -36, 276, 72, 24, C.gold); c.restore(); }
    arrow([[423, 910], [536, 910], [665, 910]], C.white, 7, T(u, 1.8, .6));
    chip(0, u, .6, 145, 1280, 220, C.teal); chip(1, u, 1.9, 638, 1280, 220, C.blue);
  } },
  R43: { col: C.orange, draw(u) {                     // umbral de cambio
    pop(u, .1, () => { box(595, 696, 63, 783, 21, C.panel2, C.gold, 3); hatch(608, 709, 39, 753, '#ffffff30'); }, { x: 626, y: 1087, from: .95, dy: 30 });
    pop(u, .3, () => { disk(514, 1080, 72, C.orange); icon('presion', 514, 1080, 92, C.white, { grosor: 2.0 }) || disk(514, 1080, 25, C.white); }, { x: 514, y: 1080, from: .5, dy: 0 });
    [[310, 284, -.8, .7], [390, 223, -.85, .8], [468, 167, -.9, .9]].forEach(([x, r, a, b], i) => arc(x, 1080, r, a, b, C.blue, 7, easeOut(T(u, .5 + i * .2, .5))));
    chip(0, u, .6, 145, 1380, 242, C.blue);
    line([[622, 890], [645, 962], [610, 1040], [651, 1136], [611, 1215], [638, 1290]], C.orange, 12, [], T(u, 1.5, .5));
    chip(1, u, 1.4, 468, 1520, 235, C.gold);
    [[740, 970], [830, 850], [842, 1110], [740, 1270]].forEach(([x, y], i) => {
      arrow([[668, 1080], [x, y]], C.teal, 7, T(u, 1.95 + i * .1, .4));
      pop(u, 2.2 + i * .1, () => dot(x, y, C.teal, 10), { x, y, from: .3, dy: 0, len: .3 });
    });
    chip(2, u, 2.3, 710, 1380, 225, C.teal);
  } },
  R44: { col: C.teal, draw(u) {                       // fuerzas en conflicto
    for (let i = 0; i < 3; i++) pop(u, .1 + i * .1, () => box(338 - i * 38, 905 + i * 24, 315, 280, 24, null, '#d6e7e330', 3), { x: 495 - i * 38, y: 1045 + i * 24, dy: 0, dx: 20 });
    pop(u, .3, () => { box(426, 853, 318, 340, 30, C.paper); box(456, 889, 258, 272, 20, '#2a3338');
      icon('objeto', 585, 1025, 148, C.white, { grosor: 1.5 }); }, { x: 585, y: 1023, from: .85, dy: 20 });
    arrow([[122, 1040], [247, 1040], [408, 1040]], C.teal, 23, T(u, .7, .6));
    arrow([[962, 1040], [845, 1040], [759, 1040]], C.orange, 20, T(u, .9, .6));
    chip(0, u, .6, 136, 839, 223, C.teal); chip(1, u, .9, 715, 1197, 289, C.orange);
    [[391, 1260], [429, 1308], [467, 1356]].forEach(([x, y], i) => line([[x, y], [x + 250, y]], '#ffffff40', 4, [], T(u, 1.5 + i * .1, .4)));
    arrow([[580, 816], [644, 735], [755, 700]], C.white, 11, T(u, 1.7, .6));
    chip(2, u, 2.1, 533, 1420, 319, C.white);
  } },
  R45: { col: C.gold, draw(u) {                       // palanca y apoyo
    line([[125, 1473], [960, 1473]], C.dim, 5, [], T(u, .05, .5));
    pop(u, .3, () => { c.beginPath(); c.moveTo(458, 1430); c.lineTo(568, 1430); c.lineTo(515, 1140); c.closePath(); c.fillStyle = C.orange; c.fill(); }, { x: 513, y: 1430, from: .5, dy: 0 });
    const e = easeInOut(T(u, 1.2, .9)), ang = -.13 * e;
    c.save(); c.translate(540, 1120); c.rotate(ang); box(-385, -27, 770, 54, 14, C.gold); c.restore();
    pop(u, .5, () => disk(515, 1148, 27, C.white), { x: 515, y: 1148, from: .3, dy: 0, len: .3 });
    c.save(); c.translate(0, (1 - e) * 52); box(741, 782, 178, 295, 24, C.panel2, C.white, 3);
  icon('carga', 830, 916, 104, C.white, { grosor: 1.7 }) || box(771, 829, 118, 173, 16, '#6b7880'); c.restore();
    arrow([[238, 750], [238, 925], [238, 1145]], C.teal, 16, T(u, .8, .6));
    arrow([[829, 1260], [829, 1150]], C.gold, 14, T(u, 1.8, .5));
    chip(0, u, .6, 123, 635, 207, C.teal); chip(1, u, .8, 413, 1495, 218, C.orange); chip(2, u, 2.1, 717, 645, 226, C.gold);
  } },
  R46: { col: C.blue, draw(u) {                       // estimulo y respuesta
    pop(u, .1, () => { box(120, 850, 235, 375, 28, C.glass, C.blue, 4); disk(333, 1038, 66, C.blue); icon('estimulo', 333, 1038, 60, C.bg, { grosor: 2.3 }) || disk(333, 1038, 25, C.bg); }, { x: 237, y: 1038, from: .9, dy: 0, dx: -30 });
    for (let i = 0; i < 3; i++) arc(326, 1038, 115 + i * 40, -.65, .65, C.blue, 4, easeOut(T(u, .5 + i * .12, .45)));
    chip(0, u, .5, 116, 1292, 279, C.blue);
    const wp = easeInOut(T(u, .9, 1.0));
    if (wp > 0) {
      c.beginPath(); c.moveTo(402, 1038);
      for (let x = 402; x <= 402 + 351 * wp; x += 8) { const t = (x - 402) / 351; c.lineTo(x, 1038 - Math.sin(t * Math.PI * 7) * Math.sin(t * Math.PI) * 108); }
      c.strokeStyle = C.teal; c.lineWidth = 10; c.lineCap = 'round'; c.stroke();
    }
    pop(u, 1.6, () => { box(790, 782, 180, 506, 24, C.glass, C.teal, 4); disk(880, 1038, 90, null, C.teal, 6); disk(880, 1038, 38, C.orange); icon('respuesta', 880, 1038, 54, C.white, { grosor: 2.3 }) || star(880, 1038, 25, C.white); }, { x: 880, y: 1038, from: .85, dy: 0, dx: 30 });
    for (let i = 0; i < 3; i++) arc(880, 1038, 120 + i * 31, -1.2, 1.2, '#41debc69', 4, easeOut(T(u, 2.0 + i * .1, .4)));
    chip(1, u, 2.0, 734, 1365, 276, C.teal);
  } },
  R47: { col: C.gold, draw(u) {                       // inercia del habito
    pop(u, .1, () => { disk(552, 1080, 305, C.panel, '#ffffff55', 6); disk(552, 1080, 231, C.panel2, C.gold, 19); disk(552, 1080, 126, C.panel, C.white, 5); icon('habito', 552, 1080, 118, C.orange, { grosor: 1.7 }) || disk(552, 1080, 35, C.orange); }, { x: 552, y: 1080, from: .8, dy: 0, len: .6 });
    const rot = -(1 - easeOut(T(u, .4, 1.5))) * 1.4 * Math.PI;
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + rot; line([[552 + 165 * Math.cos(a), 1080 + 165 * Math.sin(a)], [552 + 270 * Math.cos(a), 1080 + 270 * Math.sin(a)]], C.gold, 24); }
    chip(0, u, .6, 105, 690, 174, C.orange);
    arrow([[140, 860], [256, 790], [329, 835]], C.orange, 12, T(u, .5, .5));
    arc(552, 1080, 345, -2.7, .24, C.teal, 12, T(u, 1.2, .9));
    arrow([[883, 995], [917, 1058], [926, 1162]], C.teal, 11, T(u, 2.0, .5));
    line([[380, 1340], [266, 1460]], C.orange, 8, [16, 16], T(u, 1.8, .4));
    chip(1, u, 1.6, 395, 1448, 260, C.gold); chip(2, u, 2.2, 713, 1370, 253, C.teal);
  } },
  R48: { col: C.blue, draw(u) {                       // abanico de posibilidades
    pop(u, .1, () => { disk(540, 1390, 83, C.panel2, C.white, 4); disk(540, 1390, 26, C.teal); }, { x: 540, y: 1390, from: .5, dy: 0 });
    [[137, 762, -.12, C.teal], [387, 675, 0, C.blue], [671, 762, .12, C.orange]].forEach(([x, y, r, col], i) => {
      const d = .4 + i * .2, e = back(T(u, d, .85)); if (e <= 0) return;
      const cx = 540 + (x + 134 - 540) * e, cy = 1390 + (y + 254 - 1390) * e, s = .4 + .6 * e;
      c.save(); c.globalAlpha *= clamp(T(u, d, .25)); c.translate(cx, cy); c.rotate(r * e); c.scale(s, s);
      box(-134, -254, 268, 508, 22, C.paper); box(-113, -230, 226, 330, 16, col); disk(0, -68, 85, '#ffffff26', C.white, 5); icon('opcion' + (i + 1), 0, -68, 92, C.white, { grosor: 1.9 }) || star(0, -68, 47, C.white);
      chip(i, u, d + .6, -113, 139, 226, col); c.restore();
    });
    [[271, 1215, C.teal], [521, 1200, C.blue], [806, 1215, C.orange]].forEach(([x, y, col], i) => line([[540, 1320], [x, y]], col, 6, [], T(u, 1.45 + i * .15, .4)));
  } },
};

// ── Interfaz con render.cjs ──────────────────────────────────────────────────────────────────
let config = null, timeline = [], total = 0, rawAssets = {};
window.configure = async cfg => {
  config = cfg;
  const paths = new Set([cfg.background, ...cfg.scenes.flatMap(q => Object.values(q.images || {}))].filter(f => typeof f === 'string' && f));
  rawAssets = {};
  // Una imagen que no se puede leer deja el hueco vacio (marco neutro) en lugar de tumbar el clip.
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
  // Un hueco con la imagen vacia de Cipher (`_vacio.png`) o ilegible se trata como hueco sin imagen.
  for (const [k, f] of Object.entries(q.images || {})) IMG[k] = /_vacio\.png$/i.test(String(f)) ? null : (rawAssets[f] || null);
  const u = (t - q.start) * DESIGN / q.duration;
  c = main.getContext('2d'); c.resetTransform(); c.globalAlpha = 1;
  background(); header(u, q.title, q.accent || defs[q.id].col); defs[q.id].draw(u);
  return { template: q.id, time: t };
};

window.ready = Promise.all([document.fonts.load('700 80px Sans'), document.fonts.load('400 92px Editorial')]);
