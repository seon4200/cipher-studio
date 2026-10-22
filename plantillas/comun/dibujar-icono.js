'use strict';
/**
 * DIBUJAR UN ICONO EN EL CANVAS, DESDE DATOS LOCALES.
 *
 * POR QUE EXISTE. Las plantillas de diagrama dibujan SIEMPRE la misma geometria, hable el guion de
 * lo que hable: unas barras de colores valen igual para el polvo del Sahara que para un hacker.
 * Toda la informacion esta en los rotulos y la forma no comunica nada. MEDIDO en un video real: de
 * 32 escenas, 10 fueron diagramas y John los describio como "genericos, no comunican nada".
 *
 * La alternativa obvia -- poner una foto -- no sirve para esas escenas: son ideas, procesos y
 * metaforas, y de eso no hay fotografia. Buscarla produce relleno (un trofeo para "Megumi lo tiene
 * todo", una mancuerna para "ser fuerte").
 *
 * Un ICONO si alude al tema, y ademas:
 *   · no cuesta NADA: 1.532 iconos en un fichero local de 316 KB, sin API ni descargas
 *   · es INSTANTANEO: no hay busqueda ni verificacion (una foto cuesta ~12 s y ~0,003 USD)
 *   · SIEMPRE esta: no depende de que exista la foto ni de que un servidor responda
 *
 * El dibujo usa `Path2D` con la `d` del SVG, que el motor de Canvas de Cipher soporta
 * (@napi-rs/canvas 0.1.100, comprobado). Los iconos vienen de lucide (licencia ISC), que ya es
 * dependencia de la interfaz.
 */

/** Lienzo nominal de lucide: todas las coordenadas de los iconos van en esta caja. */
const LADO_ORIGEN = 24;

/**
 * Pinta `nombre` centrado en la caja dada.
 *
 * `grosor` va en unidades del icono (como el `stroke-width` de lucide, 2 por defecto) y se escala
 * con el dibujo, para que un icono grande no salga con lineas de pelo.
 *
 * Si el icono no existe NO se dibuja nada y se devuelve false: un nombre equivocado deja el hueco
 * vacio, que es lo mismo que pasa cuando no hay foto, y nunca rompe el render.
 */
function dibujarIcono(ctx, Path2D, catalogo, nombre, x, y, lado, opciones) {
  const o = opciones || {};
  const nodos = catalogo && catalogo[String(nombre || '').trim()];
  if (!nodos || !nodos.length) return false;

  const k = lado / LADO_ORIGEN;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.strokeStyle = o.color || '#ffffff';
  ctx.fillStyle = o.relleno || 'transparent';
  ctx.lineWidth = o.grosor == null ? 2 : o.grosor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (o.opacidad != null) ctx.globalAlpha = o.opacidad;

  for (const nodo of nodos) {
    const tipo = nodo[0];
    const a = nodo[1] || {};
    const n = clave => Number(a[clave]) || 0;
    ctx.beginPath();
    if (tipo === 'path') {
      if (!a.d) continue;
      ctx.stroke(new Path2D(String(a.d)));
      continue;
    }
    if (tipo === 'circle') ctx.arc(n('cx'), n('cy'), n('r'), 0, Math.PI * 2);
    else if (tipo === 'ellipse') ctx.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, Math.PI * 2);
    else if (tipo === 'rect') rectRedondeado(ctx, n('x'), n('y'), n('width'), n('height'), Number(a.rx) || 0);
    else if (tipo === 'line') { ctx.moveTo(n('x1'), n('y1')); ctx.lineTo(n('x2'), n('y2')); }
    else if (tipo === 'polyline' || tipo === 'polygon') {
      const pts = String(a.points || '').trim().split(/[\s,]+/).map(Number);
      for (let i = 0; i + 1 < pts.length; i += 2) (i === 0 ? ctx.moveTo : ctx.lineTo).call(ctx, pts[i], pts[i + 1]);
      if (tipo === 'polygon') ctx.closePath();
    } else continue;
    ctx.stroke();
  }
  ctx.restore();
  return true;
}

function rectRedondeado(ctx, x, y, w, h, r) {
  const radio = Math.min(r, w / 2, h / 2);
  if (radio <= 0) { ctx.rect(x, y, w, h); return; }
  ctx.moveTo(x + radio, y);
  ctx.arcTo(x + w, y, x + w, y + h, radio);
  ctx.arcTo(x + w, y + h, x, y + h, radio);
  ctx.arcTo(x, y + h, x, y, radio);
  ctx.arcTo(x, y, x + w, y, radio);
  ctx.closePath();
}

module.exports = { dibujarIcono, LADO_ORIGEN };
