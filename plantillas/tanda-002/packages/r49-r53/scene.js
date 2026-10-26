// CIPHER · tanda 002 · R49–R53 — cinco plantillas CON HUECO DE IMAGEN.
//
// POR QUÉ ESTA TANDA. La 001 (R29–R48) son plantillas de IDEA: hablan de una regla, un cuello
// de botella, dos fuerzas tirando, y de eso no hay fotografía, así que no llevan hueco. Éstas
// son lo contrario: existen para colocar una imagen real que el director encuentre, y toda su
// composición gira alrededor del hueco. Las cinco se distinguen por **qué hace la frase con la
// imagen**, no por cómo se ven, que es lo único que Jev puede entender (§7 de
// `docs/requisitos-plantillas-nuevas.md`: sólo le llegan `description` y `tags`).
//
//   R49  una imagen y nada más          presentar lo que la frase nombra
//   R50  dos imágenes enfrentadas       comparar un antes y un después
//   R51  tres imágenes en fila          enumerar tres casos de lo mismo
//   R52  imagen y bloque al lado        pegar una afirmación a la escena que la ilustra
//   R53  una principal y dos apoyos     un asunto con dos detalles que lo acompañan
//
// LAS REGLAS QUE LAS GOBIERNAN, y dónde se comprueban:
//
//  · Todos los huecos son `photo`. Ningún `cutout`: exigen PNG con transparencia y los bancos
//    dan fotos con fondo (§6 de requisitos, y los 11 cutout de hoy que no se pueden llenar).
//  · **Las cinco tienen que verse bien con el hueco vacío.** Cipher pinta el hueco transparente,
//    no la foto del ejemplo, así que el marco lo dibuja la plantilla y `slotCard` deja una
//    tarjeta neutra con su icono. Comprobado renderizando las cinco sin imágenes.
//  · Nada concreto incrustado. No hay un cuaderno ni un despertador dibujados: lo que tiene
//    significado es el hueco o un rótulo, y los adornos son geometría. Es la regla de John del
//    18-10: el objetivo es un catálogo reutilizable en cualquier tema.
//  · Texto sólo en `title`, `labels` y `caption`. Cualquier otra clave no la escribe nadie y
//    saldría el texto del ejemplo en pantalla (§5, el fallo de los 29 de 49 clips).
//  · Sin `values` en editableFields: una plantilla que lo declare no se ofrece nunca
//    (`local-catalog.ts:71`).
//
// Fondo, paleta, tipografías, tiempo normalizado y el interfaz con render.cjs son los mismos
// que en r29-r48, a propósito: así una tanda nueva no desentona con las 60 instaladas.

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
let SC = null;            // la escena (titulo, rotulos, imagenes)
let IMG = {};             // clave de hueco -> Image cargada (o null si el hueco esta vacio)
let BG = null;            // imagen de fondo de la configuracion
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
function arrow(points, col = C.teal, w = 6, p = 1) {
  if (p <= 0) return;
  line(points, col, w, [], p);
  if (p < .12) return;
  const pts = upTo(points, p), a = pts[pts.length - 2], b = pts[pts.length - 1], v = Math.atan2(b[1] - a[1], b[0] - a[0]);
  line([[b[0] - 23 * Math.cos(v - .5), b[1] - 23 * Math.sin(v - .5)], b, [b[0] - 23 * Math.cos(v + .5), b[1] - 23 * Math.sin(v + .5)]], col, w);
}
function pop(u, d, fn, o = {}) {
  const p = easeOut(T(u, d, o.len ?? .5)); if (p <= 0) return;
  const s0 = o.from ?? .9, s = s0 + (1 - s0) * p, ox = o.x ?? 0, oy = o.y ?? 0;
  c.save(); c.globalAlpha *= p;
  c.translate(ox + (o.dx ?? 0) * (1 - p), oy + (o.dy ?? 22) * (1 - p)); c.scale(s, s); c.translate(-ox, -oy);
  fn(p); c.restore();
}

// Como puede CRECER cada pildora cuando el rotulo del director es mas largo que el de muestra.
const CHIP = {
  'R49:0': { maxW: 420 },
  'R50:0': { grow: 'left', maxW: 380 }, 'R50:1': { grow: 'right', maxW: 380 },
  'R51:0': { maxW: 300 }, 'R51:1': { maxW: 300 }, 'R51:2': { maxW: 300 },
  'R52:0': { grow: 'left', maxW: 430 }, 'R52:1': { grow: 'left', maxW: 430 },
  'R53:0': { maxW: 430 }, 'R53:1': { grow: 'left', maxW: 300 }, 'R53:2': { grow: 'right', maxW: 300 },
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
// tabla CHIP: si las diez derivan igual, el conjunto se siente mecanico. Los pares enfrentados
// (R50, R53) derivan en espejo, que es lo que los hace leer como pareja.
const DERIVA = {
  'R49:sujeto':   { travelX:  10, travelY: -13, zoom: .055 },
  'R50:antes':    { travelX: -14, travelY:  -8, zoom: .040 },
  'R50:despues':  { travelX:  14, travelY:  -8, zoom: .040 },
  'R51:caso1':    { travelX:   9, travelY: -10, zoom: .050 },
  'R51:caso2':    { travelX:  -9, travelY: -12, zoom: .058 },
  'R51:caso3':    { travelX:   9, travelY: -10, zoom: .050 },
  'R52:escena':   { travelX:   4, travelY: -17, zoom: .045 },
  'R53:principal':{ travelX:  13, travelY: -10, zoom: .048 },
  'R53:apoyo1':   { travelX:  -9, travelY:  -7, zoom: .058 },
  'R53:apoyo2':   { travelX:   9, travelY:  -7, zoom: .058 },
};

// ── EL HUECO DE IMAGEN ───────────────────────────────────────────────────────────────────────
// Tarjeta de papel con la foto recortada dentro. **Sin foto no deja un agujero**: pinta un marco
// gris con la montaña y el sol de un marcador de imagen, que se lee como intencional. Es la
// regla 3 de los requisitos, y la razón de que el marco lo dibuje la plantilla y no la imagen.
function slotCard(u, d, key, x, y, w, h, angle = 0, o = {}) {
  const p = easeOut(T(u, d, o.len ?? .6)); if (p <= 0) return;
  const q = clamp(u / DESIGN);   // avance de la escena entera: mueve la foto dentro del marco
  c.save(); c.globalAlpha *= p;
  c.translate(x + w / 2 + (o.dx ?? 0) * (1 - p), y + h / 2 + (o.dy ?? 40) * (1 - p));
  c.rotate(angle + (o.spin ?? 0) * (1 - p)); const s = .92 + .08 * p; c.scale(s, s);
  c.shadowColor = '#03090cb5'; c.shadowBlur = 35; c.shadowOffsetY = 22; box(-w / 2, -h / 2, w, h, 26, C.paper);
  c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
  const m = o.margen ?? 15;
  const ix = -w / 2 + m, iy = -h / 2 + m, iw = w - m * 2, ih = h - m * 2;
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
  c.restore();
  if (o.borde) { box(-w / 2, -h / 2, w, h, 26, null, o.borde, 4); }
  c.restore();
}

// Pie de foto. Si el director no lo escribe queda en blanco y no se dibuja nada: por eso no hay
// una caja esperándolo, se dibuja con el texto o no se dibuja (§5, `caption` queda en blanco).
function pie(u, d, x, y, max, col = '#b9c4ca', align = 'center') {
  const s = cap(); if (!s) return;
  pop(u, d, () => write(s, x, y, 38, col, { w: 400, fam: 'Editorial', align, max, min: 24 }),
    { x, y, from: .96, dy: 14, len: .45 });
}

// ── Fondo y titulo (comunes) ─────────────────────────────────────────────────────────────────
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

  // R49 · UNA IMAGEN Y NADA MÁS.
  // La foto ocupa casi todo el ancho y entra ligeramente girada, como una lámina que alguien
  // deja sobre la mesa. Las escuadras de las esquinas la encuadran DESPUÉS, para que el ojo
  // vaya primero a la imagen. Un solo rótulo, pegado al borde inferior de la tarjeta.
  R49: { col: C.orange, draw(u) {
    slotCard(u, .15, 'sujeto', 110, 600, 860, 960, -.018, { dy: 54, len: .7 });
    const e = easeOut(T(u, .9, .5));
    if (e > 0) {
      c.save(); c.globalAlpha *= e;
      const g = 86, m = 26 * (1 - e);
      [[140 - m, 630 - m, 1, 1], [940 + m, 630 - m, -1, 1], [140 - m, 1530 + m, 1, -1], [940 + m, 1530 + m, -1, -1]]
        .forEach(([x, y, sx, sy]) => { line([[x + g * sx, y], [x, y], [x, y + g * sy]], ACC, 5); });
      c.restore();
    }
    chip(0, u, 1.25, 330, 1448, 420, ACC);
    pie(u, 1.6, 540, 1690, 880);
  } },

  // R50 · DOS IMÁGENES ENFRENTADAS.
  // Antes a la izquierda y después a la derecha, inclinadas en espejo para que se lean como un
  // par y no como dos cosas sueltas. La flecha se traza entre las dos cuando ya están puestas:
  // es lo que convierte la comparación en un paso de una a otra.
  R50: { col: C.teal, draw(u) {
    slotCard(u, .15, 'antes', 70, 700, 450, 560, -.035, { dx: -46, dy: 30, len: .6 });
    slotCard(u, .45, 'despues', 560, 760, 450, 560, .035, { dx: 46, dy: 30, len: .6 });
    chip(0, u, .95, 100, 1290, 380, C.dim, C.bg);
    chip(1, u, 1.15, 600, 1350, 380, ACC);
    arrow([[300, 1470], [540, 1540], [790, 1470]], ACC, 7, T(u, 1.45, .6));
    pop(u, 1.95, () => disk(540, 1540, 13, ACC), { x: 540, y: 1540, from: .2, dy: 0, len: .3 });
    pie(u, 2.1, 540, 1720, 900);
  } },

  // R51 · TRES IMÁGENES EN FILA.
  // Tres casos del mismo argumento. Van escalonadas en altura para que la fila no se lea como
  // una tabla, y cada una entra con su número y su rótulo. La línea de abajo las cose: dice que
  // son tres pruebas de lo mismo y no tres asuntos distintos.
  R51: { col: C.gold, draw(u) {
    const xs = [60, 385, 710], ys = [760, 700, 760], an = [-.03, 0, .03];
    for (let i = 0; i < 3; i++) {
      slotCard(u, .15 + i * .22, 'caso' + (i + 1), xs[i], ys[i], 310, 470, an[i], { dy: 36, len: .55 });
      pop(u, .55 + i * .22, () => {
        disk(xs[i] + 155, ys[i] - 14, 40, ACC);
        write(String(i + 1), xs[i] + 155, ys[i] - 2, 38, C.bg, { align: 'center', max: 60 });
      }, { x: xs[i] + 155, y: ys[i] - 14, from: .4, dy: 0, len: .4 });
      chip(i, u, .95 + i * .18, xs[i] + 5, ys[i] + 492, 300, ACC);
    }
    line([[120, 1400], [960, 1400]], '#ffffff44', 5, [14, 16], T(u, 1.7, .6));
    pie(u, 2.0, 540, 1560, 900);
  } },

  // R52 · IMAGEN Y BLOQUE AL LADO.
  // La imagen ocupa la izquierda y el bloque de la derecha lleva lo que se afirma de ella. Las
  // rayas del bloque son renglones, no datos: no hay cifras inventadas en ningún sitio, y si el
  // director no escribe el segundo rótulo, la pastilla sencillamente no se dibuja.
  R52: { col: C.blue, draw(u) {
    slotCard(u, .15, 'escena', 70, 660, 470, 700, -.02, { dx: -40, dy: 30, len: .65 });
    pop(u, .5, () => { box(575, 690, 440, 500, 28, C.panel, '#ffffff44', 3); box(602, 718, 386, 444, 18, C.glass); },
      { x: 795, y: 940, from: .93, dy: 26, len: .6 });
    chip(0, u, .85, 605, 745, 430, ACC);
    line([[625, 880], [965, 880]], '#ffffff66', 8, [], T(u, 1.05, .5));
    line([[625, 950], [965, 950]], '#ffffff44', 7, [], T(u, 1.2, .5));
    line([[625, 1020], [845, 1020]], '#ffffff44', 7, [], T(u, 1.35, .45));
    chip(1, u, 1.55, 605, 1070, 430, C.blue);
    line([[540, 1010], [575, 1010]], ACC, 6, [], T(u, 1.0, .35));
    pie(u, 1.95, 540, 1520, 900);
  } },

  // R53 · UNA PRINCIPAL Y DOS APOYOS.
  // La grande entra primero y las dos pequeñas se cuelgan de ella con una línea cada una. El
  // orden importa: si entrasen a la vez, las tres pesarían lo mismo y el cuadro no diría cuál
  // es el asunto y cuáles los detalles.
  R53: { col: C.teal, draw(u) {
    slotCard(u, .15, 'principal', 230, 620, 620, 520, 0, { dy: 44, len: .65 });
    chip(0, u, .8, 325, 1175, 430, ACC);
    for (let i = 0; i < 2; i++) {
      const x = i ? 600 : 120, col = i ? C.teal : C.orange;
      line([[540, 1265], [x + 180, 1330]], col, 5, [10, 12], T(u, 1.05 + i * .15, .4));
      slotCard(u, 1.15 + i * .18, 'apoyo' + (i + 1), x, 1340, 360, 290, i ? .028 : -.028, { dy: 30, len: .5 });
      chip(i + 1, u, 1.55 + i * .15, x + 30, 1660, 300, col);
    }
    pop(u, 1.95, () => disk(540, 1265, 12, C.white), { x: 540, y: 1265, from: .2, dy: 0, len: .3 });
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
  ACC = q.accent || defs[q.id].col;
  background(); header(u, q.title, ACC); defs[q.id].draw(u);
  return { template: q.id, time: t };
};

window.ready = Promise.all([document.fonts.load('700 80px Sans'), document.fonts.load('400 92px Editorial')]);
