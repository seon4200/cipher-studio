/**
 * EL ENCUADRE QUE JOHN PONE A SU VÍDEO (recorte, zoom, espejo y fondo), COMO FILTRO DE FFMPEG.
 *
 * Vivía dentro de `index.ts`. Se saca aquí (11-11-2026) sin cambiar una coma para que también lo usen las
 * pegatinas (`visuals/pegatinas.ts`): tienen que mirar el vídeo YA encuadrado, no el original sin recortar.
 */
// Ajustes de encuadre que el usuario aplica sobre SU video en el preview. Viajan desde el
// frontend a partir del paso 3; hasta entonces llegan undefined y construirAjustes devuelve
// '', de modo que el -vf sale identico al de hoy.
export type AjustesVideo = {
  crop?: { left: number; top: number; right: number; bottom: number } | null  // PORCENTAJE 0-100
  zoom?: number
  panXFrac?: number   // fraccion del ancho, NO pixeles de pantalla
  panYFrac?: number
  isMirrored?: boolean
  background?: 'blur' | 'black'
}

// Devuelve el TRAMO que se engancha detras de baseVF (que ya termina en scale=W:H), o ''
// si no hay nada que aplicar. Reproduce la cadena del preview en su mismo orden:
// object-cover -> recorte -> espejo -> zoom -> overlay sobre el fondo.
// El overlay sustituye al pad: recorta lo que se sale y deja ver el fondo donde no llega,
// asi que la salida conserva W×H y el concat sigue cuadrando.
export function construirAjustes(a: AjustesVideo | undefined, W: number, H: number): string {
  if (!a) return ''

  // h264 con yuv420p exige dimensiones pares; crop/overlay/scale exigen enteros.
  const par = (n: number) => Math.max(2, Math.round(n / 2) * 2)

  const cl = Math.max(0, (a.crop?.left ?? 0) / 100)
  const cr = Math.max(0, (a.crop?.right ?? 0) / 100)
  const ct = Math.max(0, (a.crop?.top ?? 0) / 100)
  const cb = Math.max(0, (a.crop?.bottom ?? 0) / 100)
  // Un recorte que no deja area visible se ignora en vez de tumbar el export entero.
  if (cl + cr >= 1 || ct + cb >= 1) return ''

  // El zoom del preview se acumula con la rueda (prev + delta) y puede quedarse en
  // 1.0000001 al volver al minimo. Sin esta guarda ese residuo invisible construiria el
  // grafo entero de split/overlay para no mover nada, y activaria el bloqueo por categoria.
  const zBruto = Math.max(1, Math.min(4, Number(a.zoom) || 1))
  const z = zBruto < 1.001 ? 1 : zBruto
  const mirror = !!a.isMirrored
  // Identidad: nada que componer, se devuelve la cadena de siempre.
  if (cl === 0 && cr === 0 && ct === 0 && cb === 0 && z === 1 && !mirror) return ''

  // Con z=1 el pan es 0 por definicion.
  const panX = z <= 1 ? 0 : (Number(a.panXFrac) || 0) * W
  const panY = z <= 1 ? 0 : (Number(a.panYFrac) || 0) * H

  const wc = Math.min(par(W * (1 - cl - cr)), W)
  const hc = Math.min(par(H * (1 - ct - cb)), H)
  // El redondeo a par puede empujar el recorte fuera del borde: clamp.
  const cx = Math.min(Math.round(W * cl), W - wc)
  const cy = Math.min(Math.round(H * ct), H - hc)

  // Con espejo, la esquina que queda a la IZQUIERDA en pantalla es la del borde DERECHO
  // del recorte, de ahi lef = cr.
  const lef = mirror ? cr : cl
  const x0 = Math.round(W / 2 + z * (W * lef - W / 2) + panX)
  const y0 = Math.round(H / 2 + z * (H * ct - H / 2) + panY)
  const zw = par(z * wc)
  const zh = par(z * hc)

  // El negro se deriva del propio stream con drawbox y no de una fuente color=: una fuente
  // sintetica impondria SU framerate al overlay y cambiaria el conteo de frames, que es
  // justo lo unico que no puede moverse.
  const ramaFondo = a.background === 'black'
    ? `[bg]drawbox=x=0:y=0:w=iw:h=ih:color=black@1:t=fill[fondo]`
    : `[bg]scale=${par(W * 1.2)}:${par(H * 1.2)},crop=${W}:${H},boxblur=24:2[fondo]`

  const ramaRecorte =
    `[fg]crop=${wc}:${hc}:${cx}:${cy}${mirror ? ',hflip' : ''},scale=${zw}:${zh}[rec]`

  return `,split=2[bg][fg];${ramaFondo};${ramaRecorte};` +
    `[fondo][rec]overlay=x=${x0}:y=${y0}:shortest=1`
}
