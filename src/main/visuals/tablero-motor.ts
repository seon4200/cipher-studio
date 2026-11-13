// EL DIBUJANTE DEL ESTILO «TABLERO», como texto.
//
// Igual que los motores de las plantillas, se ejecuta APARTE (un proceso de Node con
// `@napi-rs/canvas`), no dentro de Electron. Va aquí como cadena porque el empaquetado sólo
// se lleva lo que se importa: un `.cjs` suelto no llegaría a `dist-electron`. `tablero.ts`
// lo escribe en la carpeta del intento y lo lanza.
//
// REGLAS PARA TOCARLO: nada de comillas invertidas ni de `$` + llave dentro del guion (rompen la
// cadena que lo contiene). Las reglas de dibujo y el porqué están en docs/ESTILO-TABLERO.md.
//
// Entrada: la ruta de un JSON
//   { canvas, recursos, ffmpeg, fps, piezas: [{ id, frames, frase: [a, b], fotos: [..], icono, dato, salida, miniatura }] }
// Salida: un mp4 por pieza y su miniatura; por la salida estándar, una línea «PIEZA i/n id».
export const MOTOR_TABLERO = String.raw`
const fs = require('fs'), path = require('path'), cp = require('child_process'), events = require('events');
const trabajo = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const { createCanvas, loadImage, GlobalFonts, Path2D } = require(trabajo.canvas);
let ICONOS = {}, dibujarIcono = null;
try {
  ICONOS = JSON.parse(fs.readFileSync(path.join(trabajo.recursos, 'iconos.json'), 'utf8'));
  dibujarIcono = require(path.join(trabajo.recursos, 'dibujar-icono.js')).dibujarIcono;
} catch (e) {}
for (const par of [['Sans.otf', 'Sans'], ['Sans-Bold.otf', 'Sans'], ['Serif-Italic.otf', 'Editorial']]) {
  const f = path.join(trabajo.recursos, 'fonts', par[0]);
  if (fs.existsSync(f)) GlobalFonts.registerFromPath(f, par[1]);
}
const hayIcono = n => !!(n && dibujarIcono && (ICONOS.iconos || ICONOS)[n]);

const W = 1080, H = 1920, FPS = trabajo.fps || 30, COLS = 3;
const CENTRO_Y = 1010;          // bajo la frase y sobre el pie de la plataforma (170 arriba, 420 abajo)
const HILO = '#e23b3b', PAPEL = '#f1ead9', TINTA = '#1b1d1f', ACENTO = '#ff8a5c';
const clamp = x => Math.max(0, Math.min(1, x)), mezcla = (a, b, p) => a + (b - a) * p;
const sale = x => 1 - Math.pow(1 - clamp(x), 3);
const vaiven = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const azar = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const punto = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };

// Una foto que el lienzo no abre (webp o avif con nombre .jpg) se pasa a PNG; si ni así, se da por perdida.
async function abrir(fichero, i) {
  try { return await loadImage(fs.readFileSync(fichero)); } catch (e) {}
  try {
    const png = path.join(path.dirname(process.argv[2]), 'conv-' + i + '-' + path.basename(fichero).slice(0, 12) + '.png');
    cp.execFileSync(trabajo.ffmpeg, ['-v', 'error', '-y', '-i', fichero, '-frames:v', '1', png]);
    return await loadImage(fs.readFileSync(png));
  } catch (e) { return null; }
}

(async () => {
  const piezas = trabajo.piezas;
  piezas.forEach((n, i) => {
    const fila = Math.floor(i / COLS), col = fila % 2 ? COLS - 1 - (i % COLS) : i % COLS;
    n.x = 700 + col * 700 + (azar(i, 1) - .5) * 120; n.y = 800 + fila * 820 + (azar(i, 2) - .5) * 180;
    n.giro = (azar(i, 3) - .5) * 0.13;
  });
  const ANCHO_T = 700 * 2 + (COLS - 1) * 700;

  // Cada pieza se dibuja UNA vez en su lienzo y luego sólo se coloca.
  for (let i = 0; i < piezas.length; i++) {
    const n = piezas[i], cv = createCanvas(900, 1000), c = cv.getContext('2d'), cx = 450;
    const fotos = [];
    for (const f of (n.fotos || []).slice(0, 2)) { const im = await abrir(f, i); if (im) fotos.push(im); }
    const dato = String(n.dato || '');
    c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 34; c.shadowOffsetY = 16;
    let alfilerY;
    if (fotos.length) {
      const im = fotos[0], fw = 520, fh = Math.round(fw * Math.max(.72, Math.min(1.2, im.height / im.width))), b = 16, pie = dato ? 86 : 16;
      const x = cx - fw / 2 - b, y = 110;
      c.fillStyle = '#fbf9f3'; c.fillRect(x, y, fw + b * 2, fh + b + pie);
      c.shadowColor = 'transparent';
      const k = Math.max(fw / im.width, fh / im.height), sw = fw / k, sh = fh / k;
      c.drawImage(im, (im.width - sw) / 2, (im.height - sh) * .3, sw, sh, x + b, y + b, fw, fh);
      if (dato) { c.fillStyle = TINTA; c.textAlign = 'center'; c.font = '700 34px Sans'; c.fillText(dato, cx, y + b + fh + 56, fw); }
      if (fotos[1]) {             // la segunda foto, más pequeña, montada sobre la esquina de ARRIBA a la izquierda:
        // abajo tapaba el principio del dato («COL · DECRETO» en vez de «CARACOL · DECRETO»).
        const i2 = fotos[1], w2 = 230, h2 = Math.round(w2 * Math.max(.72, Math.min(1.2, i2.height / i2.width)));
        c.save(); c.translate(cx - 235, y + 70); c.rotate(-.09);
        c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 24; c.shadowOffsetY = 10; c.fillStyle = '#fbf9f3'; c.fillRect(-w2 / 2 - 10, -h2 / 2 - 10, w2 + 20, h2 + 20); c.shadowColor = 'transparent';
        const k2 = Math.max(w2 / i2.width, h2 / i2.height); c.drawImage(i2, (i2.width - w2 / k2) / 2, (i2.height - h2 / k2) * .3, w2 / k2, h2 / k2, -w2 / 2, -h2 / 2, w2, h2); c.restore();
      }
      // REGLA DE JOHN: imagen E icono juntos. El icono es apoyo: una pegatina redonda en la esquina.
      if (hayIcono(n.icono)) {
        c.save(); c.translate(x + b + fw - 6, y + b + fh - 34); c.rotate(-.1);
        c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 14; c.shadowOffsetY = 6; punto(c, 0, 0, 70, HILO); c.shadowColor = 'transparent';
        dibujarIcono(c, Path2D, ICONOS, n.icono, -43, -43, 86, { color: '#fffefa', grosor: 2 }); c.restore();
        n.pegRel = [x + b + fw - 6 - 450, y + b + fh - 34 - 500];
      }
      n.fotoRel = [0, y + b + fh * .42 - 500];
      alfilerY = y + 4;
    } else {
      // Sin foto verificada: una nota de papel con el icono grande. Es el suelo, no lo normal.
      const lado = 440, x = cx - lado / 2, y = 150;
      c.fillStyle = PAPEL; c.fillRect(x, y, lado, lado); c.shadowColor = 'transparent';
      c.textAlign = 'center'; c.fillStyle = TINTA;
      if (hayIcono(n.icono)) dibujarIcono(c, Path2D, ICONOS, n.icono, cx - 125, y + 50, 250, { color: TINTA, grosor: 1.5 });
      else { c.font = '400 70px Editorial'; c.fillText(n.frase[1] || n.frase[0], cx, y + lado / 2 + 10, lado - 50); }
      if (dato) { c.font = '700 32px Sans'; c.fillText(dato, cx, y + lado - 48, lado - 50); }
      n.fotoRel = [0, y + lado * .42 - 500];
      alfilerY = y + 6;
    }
    c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 10; c.shadowOffsetY = 6; punto(c, cx, alfilerY, 20, HILO); c.shadowColor = 'transparent';
    punto(c, cx - 6, alfilerY - 7, 6, 'rgba(255,255,255,.55)');
    n.cv = cv; n.ay = alfilerY - 500; n.conFoto = fotos.length;
  }
  const alfilerDe = n => { const s = Math.sin(n.giro), k = Math.cos(n.giro); return [n.x - n.ay * s, n.y + n.ay * k]; };

  const canvas = createCanvas(W, H), c = canvas.getContext('2d');
  function hilo(a, b, p) {
    const A = alfilerDe(a), B = alfilerDe(b), mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2 + 70, N = 40, hasta = Math.max(1, Math.round(N * p));
    for (const capa of [['rgba(0,0,0,.45)', 9, 10], [HILO, 6, 0]]) {
      c.strokeStyle = capa[0]; c.lineWidth = capa[1]; c.lineCap = 'round'; c.beginPath();
      for (let i = 0; i <= hasta; i++) { const t = i / N, q = 1 - t, x = q * q * A[0] + 2 * q * t * mx + t * t * B[0], y = q * q * A[1] + 2 * q * t * my + t * t * B[1] + capa[2]; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
    }
  }

  // LA PIEZA TIENE QUE ESTAR ENTERA PRONTO: el montaje suele usar sólo la primera mitad del clip.
  // Por eso el viaje dura un tiempo fijo (0,55 s) y no una parte de la duración.
  // ── EL MOVIMIENTO «VIVO» (13-11-2026) ─────────────────────────────────────────────────────────
  //
  // El viaje por el hilo era lento para el publico de John, acostumbrado a un corte por segundo:
  // ahora la camara CORTA a la pieza en vez de viajar hasta ella.
  //
  // UN SOLO CAMBIO BRUSCO POR CLIP, Y EL RESTO ZOOM SUAVE. La primera version encadenaba golpes de
  // zoom, giros y tres cortes dentro de la misma pieza. John, al verlo en un video entero: «los
  // cambios rapidos y bruscos para visuales se miran mal; solo un cambio brusco en el mismo clip, y
  // zoom». Asi que cada pieza tiene, como mucho, un salto -- a la foto de cerca, o un paso mas
  // cerca -- y lo demas es un empuje continuo. Sin giros, sin rebotes y sin barridos.
  // El viaje de antes sigue disponible con trabajo.movimiento = 'viaje'.
  const CERCA = 1.25;
  /** Cuando llega el unico salto, en segundos. El montaje suele usar los primeros ~2,3 s del clip. */
  const SALTO_EN = 1.0;
  const SECUENCIA = ['zoom', 'detalle', 'zoom', 'agrandar', 'zoom', 'salto'];
  const ANGULOS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-.7, -.7], [.7, -.7], [-.7, .7], [.7, .7]];
  function camaraViva(i, t, dura) {
    const n = piezas[i], s = Math.sin(n.giro), q = Math.cos(n.giro), u = clamp(t / dura);
    const cam = { x: n.x, y: n.y - 30, z: .9, giro: 0, crece: 1, vecinas: 1 };
    const tipo = i === 0 ? 'caida' : SECUENCIA[(i - 1) % SECUENCIA.length], empuje = .14 * u;
    // Hay salto solo si el clip da para verlo antes y despues.
    const tras = dura >= SALTO_EN + .6 && t >= SALTO_EN;
    if (tipo === 'caida') {            // la primera: se ve el tablero desde arriba y se cae sobre la pieza
      const p = sale(t / .5);
      cam.x = mezcla(ANCHO_T / 2, n.x, p); cam.y = mezcla(n.y + 700, n.y - 30, p); cam.z = mezcla(.34, .92, p) + empuje; return cam;
    }
    if (tipo === 'zoom') {             // la base: la pieza ya esta en cuadro y la camara se acerca despacio, derivando desde un lado distinto cada vez
      const a = ANGULOS[(i * 3) % ANGULOS.length];
      cam.x += a[0] * 70 * (1 - u); cam.y += a[1] * 70 * (1 - u); cam.z = .9 + empuje; return cam;
    }
    if (tipo === 'agrandar') {         // la pieza crece suave y las vecinas se apagan
      cam.crece = mezcla(1, 1.3, sale(t / .6)); cam.vecinas = mezcla(1, .12, sale(t / .5)); cam.z = .9 + empuje * .6; return cam;
    }
    if (tipo === 'salto') { cam.z = (tras ? 1.14 : .86) + empuje * .6; return cam; }      // un paso mas cerca, centrado
    // «detalle»: la pieza entera y, con un solo corte, la foto de cerca
    if (!tras) { cam.z = .9 + empuje * .6; return cam; }
    const d = n.fotoRel;
    cam.x = n.x + d[0] * q - d[1] * s; cam.y = n.y + d[0] * s + d[1] * q + 40; cam.z = 1.5 + empuje * .6; return cam;
  }
  function camara(i, t, dura) {
    if (trabajo.movimiento === 'viaje') return camaraViaje(i, t, dura);
    const cam = camaraViva(i, t, dura);
    // MAS CERCA (13-11-2026). John, al ver su video de Maquiavelo rehecho: «el tablero deberia tener
    // mas zoom». Todas las formas se acercan lo mismo, un 25 %: la foto pasa de ocupar la mitad del
    // ancho a unas tres quintas partes, sin llegar a pantalla completa (eso lo rechazo el 11-11).
    cam.z *= CERCA;
    if (i === piezas.length - 1 && piezas.length > 3) {     // el cierre: se aleja hasta ver el tablero a lo ancho
      const s2 = vaiven((t - 1.3) / Math.max(.8, dura - 1.3)), zt = W / ANCHO_T * .96;
      cam.x = mezcla(cam.x, ANCHO_T / 2, s2); cam.y = mezcla(cam.y, piezas[i].y - 1100, s2); cam.z = mezcla(cam.z, zt, s2);
      cam.crece = mezcla(cam.crece, 1, s2); cam.vecinas = mezcla(cam.vecinas, 1, s2); cam.giro = cam.giro * (1 - s2);
    }
    return cam;
  }
  const VIAJE = .55;
  function camaraViaje(i, t, dura) {
    const n = piezas[i], ant = piezas[i - 1] || n, ultimo = i === piezas.length - 1 && piezas.length > 3;
    const llega = vaiven(t / VIAJE), u = t / dura;
    let x = mezcla(mezcla(ant.x, n.x, .3), n.x, llega), y = mezcla(mezcla(ant.y, n.y, .3), n.y, llega);
    let z = mezcla(i ? .62 : .5, .9, llega) + .1 * u;
    if (ultimo) {                 // el cierre: se aleja hasta ver el tablero a lo ancho
      const s = vaiven((t - 1.1) / Math.max(.8, dura - 1.1)), zt = W / ANCHO_T * .96;
      x = mezcla(x, ANCHO_T / 2, s); y = mezcla(y, n.y - 1100, s); z = mezcla(z, zt, s);
    }
    return { x: x, y: y, z: z };
  }
  function dibuja(i, t, dura) {
    const cam = camara(i, t, dura);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = '#0b0c0d'; c.fillRect(0, 0, W, H);
    const vivo = trabajo.movimiento !== 'viaje', vecinas = cam.vecinas === undefined ? 1 : cam.vecinas;
    c.translate(W / 2, CENTRO_Y); c.rotate(cam.giro || 0); c.scale(cam.z, cam.z); c.translate(-cam.x, -cam.y);
    const paso = 90, x0 = cam.x - W / 2 / cam.z, y0 = cam.y - CENTRO_Y / cam.z, x1 = x0 + W / cam.z, y1 = y0 + H / cam.z;
    if (cam.z > .45) { c.fillStyle = 'rgba(255,255,255,.07)'; for (let x = Math.floor(x0 / paso) * paso; x < x1; x += paso) for (let y = Math.floor(y0 / paso) * paso; y < y1; y += paso) c.fillRect(x - 2, y - 2, 4, 4); }
    // Con el movimiento vivo la pieza ya esta encendida al cortar a ella; con el viaje se enciende al llegar.
    const aparece = vivo ? sale(t / .08) : sale((t - .12) / .3);
    for (let j = 0; j < piezas.length; j++) {
      const n = piezas[j], a = (j < i ? 1 : j === i ? mezcla(.2, 1, aparece) : .2) * (j === i ? 1 : vecinas);   // lo que aún no se ha contado espera en penumbra
      if (n.x < x0 - 900 || n.x > x1 + 900 || n.y < y0 - 1000 || n.y > y1 + 1000) continue;
      c.save(); c.translate(n.x, n.y); c.rotate(n.giro); const e = j === i ? (vivo ? (cam.crece || 1) : mezcla(1.1, 1, aparece)) : 1; c.scale(e, e);
      c.globalAlpha = a; c.drawImage(n.cv, -450, -500); c.restore(); c.globalAlpha = 1;
    }
    c.globalAlpha = vecinas;
    for (let j = 1; j <= i; j++) hilo(piezas[j - 1], piezas[j], j < i ? 1 : sale(t / (vivo ? .25 : .5)));
    c.globalAlpha = 1;
    // La frase: fija en pantalla, entera a los 0,2 s.
    c.setTransform(1, 0, 0, 1, 0, 0);
    let g = c.createLinearGradient(0, 0, 0, 640); g.addColorStop(0, 'rgba(8,9,10,.97)'); g.addColorStop(.62, 'rgba(8,9,10,.86)'); g.addColorStop(1, 'rgba(8,9,10,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, 640);
    g = c.createLinearGradient(0, H - 620, 0, H); g.addColorStop(0, 'rgba(8,9,10,0)'); g.addColorStop(.6, 'rgba(8,9,10,.8)'); g.addColorStop(1, 'rgba(8,9,10,.95)');
    c.fillStyle = g; c.fillRect(0, H - 620, W, 620);
    const n = piezas[i], p = sale(t / .2); c.globalAlpha = p; c.textAlign = 'center';
    const cabe = (s, peso, fam, z) => { c.font = peso + ' ' + z + 'px ' + fam; while (z > 34 && c.measureText(s).width > 960) { z -= 2; c.font = peso + ' ' + z + 'px ' + fam; } return z; };
    const a = String(n.frase[0] || ''), b = String(n.frase[1] || '');
    cabe(a, '700', 'Sans', 70); c.fillStyle = '#fffefa'; c.fillText(a, W / 2, 300 + (1 - p) * 22);
    if (b) { const z2 = cabe(b, '400', 'Editorial', 80); c.fillStyle = ACENTO; c.fillText(b, W / 2, 300 + z2 + 12 + (1 - p) * 22); }
    c.globalAlpha = 1;
  }

  for (let i = 0; i < piezas.length; i++) {
    const n = piezas[i], frames = Math.max(1, Math.round(n.frames)), dura = frames / FPS;
    fs.mkdirSync(path.dirname(n.salida), { recursive: true });
    const ff = cp.spawn(trabajo.ffmpeg, ['-v', 'error', '-y', '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', W + 'x' + H, '-framerate', String(FPS), '-i', 'pipe:0',
      '-an', '-c:v', 'libx264', '-threads', '4', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', n.salida], { stdio: ['pipe', 'inherit', 'inherit'] });
    let fallo = null; ff.stdin.on('error', e => { fallo = e; });
    const fin = new Promise((res, rej) => ff.once('close', k => k === 0 ? res() : rej(Error('ffmpeg ' + k))));
    for (let f = 0; f < frames; f++) { if (fallo) throw fallo; dibuja(i, f / FPS, dura); if (!ff.stdin.write(canvas.data())) await events.once(ff.stdin, 'drain'); }
    ff.stdin.end(); await fin;
    if (n.miniatura) { dibuja(i, Math.min(dura - 1 / FPS, Math.max(.7, dura * .5)), dura); fs.mkdirSync(path.dirname(n.miniatura), { recursive: true }); fs.writeFileSync(n.miniatura, canvas.toBuffer('image/jpeg', .9)); }
    console.log('PIEZA ' + (i + 1) + '/' + piezas.length + ' ' + n.id + ' fotos=' + n.conFoto);
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
`;
