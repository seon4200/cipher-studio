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
