const { createCanvas, loadImage, GlobalFonts } = require('C:/Users/John Benites/AppData/Roaming/cipher-studio/visuals-library/versions/templates-2026-10-21.2/node_modules/@napi-rs/canvas')
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const F = 'C:/graphify/plantilla-objetos-vivos/fonts/'
GlobalFonts.registerFromPath(F + 'Sans-Bold.otf', 'OVSans')
GlobalFonts.registerFromPath(F + 'Sans.otf', 'OVSansFina')
GlobalFonts.registerFromPath(F + 'Serif-Italic.otf', 'OVSerif')
const W = 1080, H = 1920, cx = W / 2, FPS = 30, POR = 3.0

// ── LA BANDA: todo tiene que caber aqui dentro, y se comprueba midiendo ──
const BANDA = { x0: 110, x1: 970, y0: 1300, y1: 1800 }

const CREMA = '#F8F6F0', TINTA = '#0A0C10'
// el color ya NO toca la tipografia: solo pinta barras, anillos y chapas
const TURQ = '#00E5A0', AMBAR = '#FFB300', NAR = '#FF6B2C', AZUL = '#2E9BFF', ROJO = '#FF3B30', VIOL = '#9B6BFF'

const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3)
const over = x => { if (x <= 0) return 0; if (x >= 1) return 1
  const c = 2.2; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2) }
const tr = (t, a, b) => ease((t - a) / (b - a))

function T(ctx, t, x, y, px, fu, color, al, g) {
  ctx.font = px + 'px ' + (fu || 'OVSans'); ctx.textAlign = al || 'center'
  ctx.lineJoin = 'round'; ctx.miterLimit = 2
  if (g !== 0) { ctx.strokeStyle = TINTA; ctx.lineWidth = g || Math.max(6, px * 0.072); ctx.strokeText(t, x, y) }
  ctx.fillStyle = color; ctx.fillText(t, x, y)
}
function Forma(ctx, fn, color, g) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.strokeStyle = TINTA; ctx.lineWidth = g || 9
  fn(); ctx.stroke(); ctx.fillStyle = color; ctx.fill(); ctx.restore()
}
function cubrir(ctx, img, x, y, w, h) {
  const e = Math.max(w / img.width, h / img.height)
  ctx.drawImage(img, x + (w - img.width * e) / 2, y + (h - img.height * e) / 2, img.width * e, img.height * e)
}
const trazo = {
  circulo: (c, x, y, s) => { c.beginPath(); c.arc(x, y, s, 0, 6.2832) },
  cuadro:  (c, x, y, s) => { c.beginPath(); c.roundRect(x - s, y - s, s * 2, s * 2, s * 0.14) },
  hexa:    (c, x, y, s) => { c.beginPath()
                              for (let i = 0; i < 6; i++) { const a = -1.5708 + i * 1.0472
                                const px = x + Math.cos(a) * s, py = y + Math.sin(a) * s
                                i ? c.lineTo(px, py) : c.moveTo(px, py) } c.closePath() },
  rombo:   (c, x, y, s) => { c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y)
                              c.lineTo(x, y + s); c.lineTo(x - s, y); c.closePath() },
  retrato: (c, x, y, s) => { c.beginPath(); c.roundRect(x - s * 0.72, y - s, s * 1.44, s * 2, s * 0.12) },
  esquina: (c, x, y, s) => { const k = s * 0.42; c.beginPath()
                              c.moveTo(x - s, y - s); c.lineTo(x + s - k, y - s); c.lineTo(x + s, y - s + k)
                              c.lineTo(x + s, y + s); c.lineTo(x - s, y + s); c.closePath() },
  blob:    (c, x, y, s) => { c.beginPath()
                              for (let i = 0; i <= 36; i++) { const a = i / 36 * 6.2832
                                const r = s * (1 + 0.1 * Math.sin(a * 3 + 0.7) + 0.06 * Math.cos(a * 5))
                                const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.92
                                i ? c.lineTo(px, py) : c.moveTo(px, py) } c.closePath() },
  pildora: (c, x, y, s) => { c.beginPath(); c.roundRect(x - s * 1.3, y - s * 0.72, s * 2.6, s * 1.44, s * 0.72) },
  tira:    (c, x, y, s) => { c.beginPath(); c.roundRect(x - s * 1.55, y - s * 0.55, s * 3.1, s * 1.1, s * 0.1) },
}
function foto(ctx, img, forma, x, y, s, p, giro, gris) {
  if (p <= 0) return
  const k = over(p)
  ctx.save(); ctx.translate(x, y); ctx.rotate((giro || 0) * k); ctx.scale(k, k); ctx.translate(-x, -y)
  Forma(ctx, () => trazo[forma](ctx, x, y, s + 10), CREMA, 9)
  ctx.save(); trazo[forma](ctx, x, y, s); ctx.clip()
  if (gris) ctx.filter = 'grayscale(100%)'
  cubrir(ctx, img, x - s * 1.7, y - s * 1.7, s * 3.4, s * 3.4); ctx.restore(); ctx.restore()
}
function corchetes(ctx, x, y, s, p, color) {
  if (p <= 0) return
  const L = 40 * ease(p), d = s + 32
  ctx.save(); ctx.strokeStyle = TINTA; ctx.lineWidth = 12; ctx.lineCap = 'square'
  const dib = () => { for (const [sx, sy] of [[1,1],[-1,1],[1,-1],[-1,-1]]) {
    ctx.beginPath(); ctx.moveTo(x - sx * d + sx * L, y - sy * d)
    ctx.lineTo(x - sx * d, y - sy * d); ctx.lineTo(x - sx * d, y - sy * d + sy * L); ctx.stroke() } }
  dib(); ctx.strokeStyle = color; ctx.lineWidth = 5; dib(); ctx.restore()
}
function insignia(ctx, t, x, y, p, bg) {
  if (p <= 0) return
  const k = over(p)
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k)
  Forma(ctx, () => { ctx.beginPath(); ctx.arc(0, 0, 40, 0, 6.2832) }, bg, 8)
  T(ctx, t, 0, 13, 34, 'OVSans', TINTA, 'center', 0); ctx.restore()
}
function cinta(ctx, t, x, y, px, p, bg, giro) {
  if (p <= 0) return
  const s = px || 32
  ctx.font = s + 'px OVSans'
  const an = ctx.measureText(t).width + s * 1.4, al = s + 26
  ctx.save(); ctx.translate(x, y); ctx.rotate(giro || 0); ctx.scale(ease(p), 1)
  Forma(ctx, () => { ctx.beginPath(); ctx.roundRect(-an / 2, -al / 2, an, al, 9) }, bg, 8)
  ctx.restore()
  ctx.save(); ctx.globalAlpha = ease(p); ctx.translate(x, y); ctx.rotate(giro || 0)
  T(ctx, t, 0, s * 0.36, s, 'OVSans', TINTA, 'center', 0); ctx.restore()
}
function pestana(ctx, t, x, y, p, color, lado) {
  if (p <= 0) return
  const k = ease(p), L = lado || 1
  ctx.font = '28px OVSans'; const an = ctx.measureText(t).width + 36
  ctx.save(); ctx.translate(x, y); ctx.scale(L * k, 1)
  Forma(ctx, () => { ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(an - 20, -24)
    ctx.lineTo(an, 0); ctx.lineTo(an - 20, 24); ctx.lineTo(0, 24); ctx.closePath() }, color, 8)
  ctx.restore()
  ctx.save(); ctx.globalAlpha = k; T(ctx, t, x + L * (an - 16) / 2, y + 10, 28, 'OVSans', TINTA, 'center', 0); ctx.restore()
}
function pie(ctx, t, x, y, p, color) {
  if (p <= 0) return
  ctx.font = '28px OVSans'; const an = ctx.measureText(t).width + 40
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ease(p))
  Forma(ctx, () => { ctx.beginPath(); ctx.roundRect(-an / 2, -24, an, 48, 9) }, color, 8)
  ctx.restore()
  ctx.save(); ctx.globalAlpha = ease(p); T(ctx, t, x, y + 10, 28, 'OVSans', TINTA, 'center', 0); ctx.restore()
}
function marcas(ctx, x, y, s, n, p, color) {
  if (p <= 0) return
  const vis = Math.floor(n * ease(p))
  ctx.save(); ctx.lineCap = 'round'
  for (let i = 0; i < vis; i++) {
    const a = -1.5708 + i / n * 6.2832, l = i % 5 === 0 ? 22 : 12
    ctx.strokeStyle = TINTA; ctx.lineWidth = 9
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * (s + 16), y + Math.sin(a) * (s + 16))
    ctx.lineTo(x + Math.cos(a) * (s + 16 + l), y + Math.sin(a) * (s + 16 + l)); ctx.stroke()
    ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.stroke()
  }
  ctx.restore()
}
function arcoSobre(ctx, x, y, r, frac, color) {
  if (frac <= 0.005) return
  ctx.save(); ctx.lineCap = 'round'
  ctx.strokeStyle = TINTA; ctx.lineWidth = 24
  ctx.beginPath(); ctx.arc(x, y, r, -1.5708, -1.5708 + 6.2832 * frac); ctx.stroke()
  ctx.strokeStyle = color; ctx.lineWidth = 15
  ctx.beginPath(); ctx.arc(x, y, r, -1.5708, -1.5708 + 6.2832 * frac); ctx.stroke(); ctx.restore()
}
function barra(ctx, x, y, an, frac, color, alto) {
  const h = alto || 30
  Forma(ctx, () => { ctx.beginPath(); ctx.roundRect(x, y, an, h, h / 2) }, 'rgba(10,12,16,0.6)', 8)
  if (frac > 0.015) Forma(ctx, () => { ctx.beginPath(); ctx.roundRect(x, y, an * frac, h, h / 2) }, color, 8)
}
const num = (v, p) => String(Math.round(v * p))
// la cifra: blanca SIEMPRE, con un subrayado de color debajo. El color no entra en la letra.
function cifra(ctx, t, x, y, px, p, color, al) {
  if (p <= 0) return
  ctx.save(); ctx.globalAlpha = ease(p)
  T(ctx, t, x, y, px, 'OVSans', CREMA, al || 'center')
  ctx.font = px + 'px OVSans'; const an = ctx.measureText(t).width
  const x0 = al === 'left' ? x : x - an / 2
  Forma(ctx, () => { ctx.beginPath(); ctx.roundRect(x0, y + px * 0.14, an * ease(p), 9, 5) }, color, 5)
  ctx.restore()
}

const M = {}
M['hexagono'] = (c, t, a) => {
  foto(c, a, 'hexa', 302, 1492, 150, tr(t, 0.00, 0.50))
  corchetes(c, 302, 1492, 150, tr(t, 0.45, 0.85), AMBAR)
  pie(c, 'LO QUE SE NARRA', 302, 1706, tr(t, 0.80, 1.15), CREMA)
  const q = ease(tr(t, 0.70, 1.70))
  cifra(c, num(74, q) + ' %', 512, 1470, 76, tr(t, 0.70, 1.00), TURQ, 'left')
  barra(c, 512, 1530, 400, 0.74 * q, TURQ)
}
M['rombo'] = (c, t, a) => {
  const q = ease(tr(t, 0.00, 0.90))
  cifra(c, '+' + num(400, q) + ' %', 740, 1432, 72, tr(t, 0.00, 0.35), TURQ)
  foto(c, a, 'rombo', 310, 1502, 150, tr(t, 0.50, 1.05), 0.06)
  marcas(c, 310, 1502, 150, 36, tr(t, 0.95, 1.70), TURQ)
  cinta(c, 'DESDE CERO', 740, 1572, 32, tr(t, 1.05, 1.40), TURQ)
}
M['retrato'] = (c, t, a) => {
  foto(c, a, 'retrato', 250, 1520, 160, tr(t, 0.00, 0.48))
  pestana(c, 'CASO 01', 300, 1350, tr(t, 0.40, 0.75), ROJO)
  const q = ease(tr(t, 0.30, 1.30))
  cifra(c, num(88000, q).replace(/\B(?=(\d{3})+(?!\d))/g, '.'), 440, 1490, 68, tr(t, 0.30, 0.65), AMBAR, 'left')
  if (t > 0.9) { c.save(); c.globalAlpha = ease(tr(t, 0.90, 1.25))
    T(c, 'articulos liberados', 440, 1570, 34, 'OVSerif', CREMA, 'left'); c.restore() }
  barra(c, 440, 1600, 400, q, AMBAR, 24)
}
M['esquina cortada'] = (c, t, a) => {
  foto(c, a, 'esquina', 300, 1496, 155, tr(t, 0.00, 0.50), -0.03)
  cinta(c, 'EL DATO', 300, 1346, 30, tr(t, 0.48, 0.85), AMBAR, -0.05)
  cifra(c, num(23, ease(tr(t, 0.70, 1.60))), 530, 1486, 100, tr(t, 0.70, 1.00), NAR, 'left')
  if (t > 1.0) { c.save(); c.globalAlpha = ease(tr(t, 1.00, 1.40))
    T(c, 'de cada 100', 530, 1566, 40, 'OVSerif', CREMA, 'left'); c.restore() }
}
M['blob'] = (c, t, a) => {
  arcoSobre(c, 324, 1512, 196, 0.75 * ease(tr(t, 0.00, 0.95)), AMBAR)
  foto(c, a, 'blob', 324, 1512, 150, tr(t, 0.40, 0.95))
  insignia(c, '%', 460, 1376, tr(t, 0.90, 1.20), AMBAR)
  cifra(c, num(75, ease(tr(t, 0.95, 1.70))) + ' %', 584, 1532, 84, tr(t, 0.95, 1.25), AMBAR, 'left')
}
M['pildora'] = (c, t, a) => {
  foto(c, a, 'pildora', cx, 1440, 135, tr(t, 0.00, 0.50))
  insignia(c, '3', cx - 185, 1350, tr(t, 0.45, 0.80), VIOL)
  pie(c, 'POR CADA UNO', cx, 1570, tr(t, 0.60, 0.95), CREMA)
  cifra(c, '3 : 1', cx, 1710, 88, tr(t, 0.80, 1.15), VIOL)
}
M['dos cuadros'] = (c, t, a, b) => {
  foto(c, a, 'cuadro', 290, 1460, 130, tr(t, 0.00, 0.45), -0.05, true)
  foto(c, b, 'cuadro', 620, 1520, 130, tr(t, 0.60, 1.05), 0.05)
  cinta(c, 'ANTES', 290, 1635, 28, tr(t, 0.40, 0.70), ROJO)
  cinta(c, 'AHORA', 620, 1695, 28, tr(t, 1.00, 1.30), TURQ)
  cifra(c, '32 $', 860, 1440, 56, tr(t, 0.50, 0.85), ROJO)
  cifra(c, '0 $', 860, 1560, 56, tr(t, 1.10, 1.45), TURQ)
}
M['tira ancha'] = (c, t, a) => {
  if (t > 0.05) { c.save(); c.globalAlpha = ease(tr(t, 0.00, 0.45))
    T(c, 'lo que nadie mira', cx, 1388, 50, 'OVSerif', CREMA); c.restore() }
  foto(c, a, 'tira', cx, 1528, 185, tr(t, 0.40, 0.95))
  corchetes(c, cx, 1528, 185, tr(t, 0.90, 1.25), AZUL)
  const q = ease(tr(t, 1.05, 1.95))
  barra(c, 250, 1690, 400, 0.46 * q, AZUL)
  cifra(c, num(46, q) + ' %', 690, 1710, 56, tr(t, 1.05, 1.35), AZUL, 'left')
}

const nombres = Object.keys(M)
let FOTO_A, FOTO_B
// ── LA MEDIDA: huella real en pixeles del fotograma final de cada una ────
function medir() {
  return nombres.map(n => {
    const c = createCanvas(W, H), ctx = c.getContext('2d'); ctx.textBaseline = 'alphabetic'
    M[n](ctx, POR - 0.4, FOTO_A, FOTO_B)
    const d = c.data()
    let x0 = W, x1 = 0, y0 = H, y1 = 0
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (d[(y * W + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    }
    const dentro = x0 >= BANDA.x0 && x1 <= BANDA.x1 && y0 >= BANDA.y0 && y1 <= BANDA.y1
    return { n, x0, x1, y0, y1, an: x1 - x0, al: y1 - y0, pc: ((x1 - x0) * (y1 - y0) / (W * H) * 100), dentro }
  })
}
const porG = Math.round(POR * FPS), total = nombres.length * porG
;(async () => {
  FOTO_A = await loadImage(process.argv[3]); FOTO_B = await loadImage(process.argv[4])
  const tabla = medir()
  console.log('\n  banda permitida: x ' + BANDA.x0 + '-' + BANDA.x1 + '   y ' + BANDA.y0 + '-' + BANDA.y1 +
    '   (' + (BANDA.x1 - BANDA.x0) + ' x ' + (BANDA.y1 - BANDA.y0) + ' px, ' +
    ((BANDA.x1 - BANDA.x0) * (BANDA.y1 - BANDA.y0) / (W * H) * 100).toFixed(1) + ' % del cuadro)\n')
  for (const r of tabla) console.log('  ' + (r.dentro ? 'OK      ' : 'SE SALE ') + r.n.padEnd(16) +
    ' ' + String(r.an).padStart(4) + ' x ' + String(r.al).padStart(4) + ' px   ' +
    r.pc.toFixed(1).padStart(4) + ' %   y ' + r.y0 + '-' + r.y1 + '   x ' + r.x0 + '-' + r.x1)
  console.log('')
  fs.writeFileSync(process.argv[2] + '/medida.json', JSON.stringify(tabla, null, 1))
  if (process.argv.includes('--solo-medir')) return

  const ff = spawn('ffmpeg', ['-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', W + 'x' + H, '-r', String(FPS), '-i', 'pipe:0',
    '-stream_loop', '-1', '-i', process.argv[5],
    '-filter_complex', '[1:v]scale=' + W + ':' + H + ',setsar=1[v];[v][0:v]overlay=0:0:shortest=1[o]',
    '-map', '[o]', '-t', String(total / FPS), '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-an',
    process.argv[2] + '/formas.mp4'], { stdio: ['pipe', 'ignore', 'pipe'] })
  let err = ''; ff.stderr.on('data', d => { err += d })
  ff.on('close', k => console.log(k === 0 ? '  listo: formas.mp4  ' + nombres.length + ' x 3 s' : '  ffmpeg ' + k + ' ' + err.slice(-400)))
  const banda = process.argv.includes('--banda')
  for (let i = 0; i < total; i++) {
    const idx = Math.floor(i / porG), local = (i % porG) / FPS
    const c = createCanvas(W, H), ctx = c.getContext('2d'); ctx.textBaseline = 'alphabetic'
    const sale = local > POR - 0.32 ? ease((local - (POR - 0.32)) / 0.32) : 0
    ctx.save(); ctx.globalAlpha = 1 - sale; ctx.translate(0, sale * 36)
    M[nombres[idx]](ctx, local, FOTO_A, FOTO_B)
    ctx.restore()
    if (banda) { ctx.save(); ctx.strokeStyle = 'rgba(255,40,40,0.85)'; ctx.lineWidth = 3; ctx.setLineDash([14, 10])
      ctx.strokeRect(BANDA.x0, BANDA.y0, BANDA.x1 - BANDA.x0, BANDA.y1 - BANDA.y0); ctx.restore() }
    ctx.globalAlpha = (1 - sale) * 0.85
    T(ctx, nombres[idx], cx, 1880, 24, 'OVSansFina', 'rgba(248,246,240,0.9)', 'center', 4)
    const bu = Buffer.from(c.data().buffer)
    if (!ff.stdin.write(bu)) await new Promise(r => ff.stdin.once('drain', r))
  }
  ff.stdin.end()
})()
