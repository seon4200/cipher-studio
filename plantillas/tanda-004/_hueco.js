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
