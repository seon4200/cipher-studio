// ── Las seis de este paquete ─────────────────────────────────────────────────────────────────
const defs = {

  // R75 · LA LISTA QUE CRECE Y REMATA.
  // Las filas se van sumando, cada una un poco más ancha que la anterior, y la ÚLTIMA se lleva el
  // acento y entra con un golpe más marcado: es el «y es más». El retardo CRECE entre filas, así
  // que el final se nota aunque todas sean iguales de tamaño.
  // Cuántas hay lo dice el director: se cuentan los rótulos que escriba, de tres a cinco.
  R75: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    const vivas = [0, 1, 2, 3, 4].filter(i => lab(i));
    const n = Math.max(3, Math.min(5, vivas.length || 3));
    panel(u, .2, 80, 600, 920, 760, ACC, { r: 30 });
    if (easeOut(T(u, .2, .55)) > .5) rejilla(90, 610, 900, 740, 46);
    const h = 118, separacion = 22, y0 = 650;
    let d = .55;
    for (let i = 0; i < n; i++) {
      const ultima = i === n - 1, w = 540 + i * 78;
      const p = easeOut(T(u, d, ultima ? .42 : .5));
      d += .34 + i * .055;
      if (p <= 0) continue;
      const y = y0 + i * (h + separacion), col = ultima ? ACC : '#6c7a81';
      c.save(); c.globalAlpha *= p;
      c.translate((1 - p) * (ultima ? -34 : -22), 0);
      box(120, y, w * (ultima ? .94 + .06 * p : 1), h, 22, col + (ultima ? '2e' : '1a'), col, ultima ? 4 : 3);
      box(120, y, 8, h, 4, col);
      icon('paso' + (i + 1), 196, y + h / 2, 74, col, { grosor: 1.7 })
        || disk(196, y + h / 2, 26, null, col, 4);
      c.restore();
      chip(i, u, d - .18, 256, y + 26, w - 170, col, C.bg);
      if (ultima) pepitas(150, y + h + 40, 3, ACC, easeOut(T(u, d + .1, .35)), 24);
    }
    // Bajo la lista, la escena. Vacío no se dibuja: las filas ya se sostienen solas.
    hueco(u, 2.45, 'escena', 170, 1356, 740, 162, ACC, null, { r: 22 });
    pie(u, 2.82, 540, 1632, 900);
  } },

  // R76 · VARIOS DE LO MISMO, CON ICONO.
  // De tres a seis teselas del mismo rango, cada una con su icono y su rótulo, sin que ninguna
  // destaque. El NÚMERO LO DECIDE EL DIRECTOR: se cuentan los rótulos que escriba. Fijarlo en
  // tres habría dejado fuera la escena del vídeo que enumera cinco cosas.
  // Entran en DOS OLEADAS: todas a la vez se lee como un bloque, y una a una alarga demasiado.
  // Ni R05/R13/R16 (tres, y con foto) ni R67 (piezas DENTRO de algo) sirven para esto.
  R76: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    const vivas = [0, 1, 2, 3, 4, 5].filter(i => lab(i));
    const n = Math.max(3, Math.min(6, vivas.length || 4));
    const cols = n <= 4 ? 2 : 3, filas = Math.ceil(n / cols);
    const w = cols === 2 ? 400 : 272, h = filas >= 3 ? 236 : 300;
    const gx = 22, gy = 24;
    const ancho = cols * w + (cols - 1) * gx, x0 = 540 - ancho / 2;
    const altura = filas * h + (filas - 1) * gy, y0 = 1010 - altura / 2;
    panel(u, .2, x0 - 30, y0 - 30, ancho + 60, altura + 60, ACC, { r: 30 });
    for (let k = 0; k < n; k++) {
      const i = k % cols, j = Math.floor(k / cols);
      // La última fila se CENTRA cuando no va llena: con cinco en dos filas de tres, dejarla a
      // la izquierda abre un hueco que se lee como que falta algo.
      const enFila = Math.min(cols, n - j * cols);
      const x = x0 + (cols - enFila) * (w + gx) / 2 + i * (w + gx), y = y0 + j * (h + gy);
      const p = easeOut(T(u, .6 + (k % 2) * .34, .55));
      if (p <= 0) continue;
      c.save(); c.globalAlpha *= p;
      c.translate(0, (1 - p) * 26);
      box(x, y, w, h, 22, ACC + '14', '#ffffff2e', 3);
      box(x, y, w, 7, 4, ACC + 'cc');
      // LAS DOS PRIMERAS TESELAS ADMITEN FOTO. Sólo dos: con foto en todas, una enumeración de
      // seis se vuelve un muro de imágenes y deja de leerse como una lista. Sin foto, su icono.
      const conFoto = k < 2 && hueco(u, .7 + k * .3, 'foto' + (k + 1),
        x + 14, y + 18, w - 28, h * .5, ACC, null, { r: 14, filo: false });
      if (!conFoto) icon('cosa' + (k + 1), x + w / 2, y + h * .4, h * .42, ACC, { grosor: 1.7 })
        || disk(x + w / 2, y + h * .4, h * .15, null, ACC, 4);
      c.restore();
      chip(k, u, 1.1 + k * .1, x + 10, y + h - 86, w - 20, ACC, C.bg);
    }
    const b = T(u, 2.1, .7);
    if (b > 0 && b < 1) {
      c.save(); c.beginPath(); c.roundRect(x0, y0, ancho, altura, 22); c.clip();
      line([[x0 + ancho * b, y0], [x0 + ancho * b, y0 + altura]], ACC + '2a', 22);
      c.restore();
    }
    pie(u, 2.7, 540, 1660, 900);
  } },

  // R77 · CERRAR VOLVIENDO A LA APERTURA.
  // La frase del principio, reducida y enmarcada arriba; debajo la confirmación en grande. El
  // arco sube de la segunda a la primera y, al llegar, la de arriba se ENCIENDE: eso es darle la
  // razón. El arco se dibuja una sola vez, de abajo arriba, nunca al revés.
  // R64 cierra CORRIGIENDO lo dicho; esto cierra CONFIRMÁNDOLO, y es el cierre de bucle del
  // género: se abre con una frase y se vuelve a ella.
  R77: { col: C.gold, draw(u) {
    costura(u, .3, ACC);
    const llega = easeOut(T(u, 1.75, .6));
    pop(u, .4, () => {
      box(150, 660, 780, 210, 26, C.panel, llega > .5 ? ACC + 'aa' : '#ffffff2a', 3);
      if (llega > .5) box(150, 660, 780, 6, 3, ACC);
    }, { x: 540, y: 765, from: .95, dy: 22, len: .5 });
    const a = easeOut(T(u, .58, .5));
    if (a > 0) {
      c.save(); c.globalAlpha *= a * (llega > .5 ? 1 : .62);
      write(lab(0), 540, 782, 46, llega > .5 ? C.white : '#8d9aa0',
        { w: 400, fam: 'Editorial', align: 'center', max: 700, min: 26 });
      c.restore();
    }
    const p = easeOut(T(u, 1.0, .7));
    if (p > 0) {
      c.save(); c.globalAlpha *= p;
      write(lab(1) || '', 540, 1240 - 12 * (1 - p), 104, C.white,
        { w: 400, fam: 'Editorial', align: 'center', max: 820, min: 48 });
      c.restore();
    }
    // El arco sube de la confirmación a la frase de apertura, y sólo en ese sentido.
    senal([[948, 1160], [948, 960], [700, 886]], ACC, easeOut(T(u, 1.5, .62)), 6);
    if (llega > .3) escuadras([150, 660, 930, 870], ACC, easeOut(T(u, 1.9, .4)), 44);
    line([[380, 1310], [700, 1310]], ACC, 6, [], easeOut(T(u, 2.25, .5)));
    // Bajo la confirmación, la escena. Vacío no se dibuja: el cierre es de palabra, no de imagen.
    hueco(u, 2.4, 'escena', 200, 1368, 680, 176, ACC, null, { r: 22 });
    pie(u, 2.8, 540, 1648, 900);
  } },

  // R78 · RASGO POR RASGO.
  // Dos columnas con cabecera y de tres a cinco filas de rasgos. Las marcas LLENAS van siempre en
  // la columna de la izquierda y las HUECAS en la derecha: el motor no puede saber quién cumple
  // qué —eso sería inventar datos—, así que la plantilla sirve el caso que de verdad se dice en
  // voz alta, «esto sí, aquello no». El director escribe las dos cabeceras y los rasgos.
  // R03 y R17 dicen que dos cosas son distintas; ninguna dice EN QUÉ.
  R78: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    const rasgos = [2, 3, 4, 5, 6].filter(i => lab(i));
    const n = Math.max(3, Math.min(5, rasgos.length || 4));
    panel(u, .2, 80, 600, 920, 820, ACC, { r: 30 });
    const xA = 596, xB = 848, y0 = 800, paso = Math.min(126, 560 / n);
    // LAS CABECERAS LLEVAN FOTO: es donde una comparación la pide, en quién es cada lado. Vacías,
    // su icono, que es como se veía antes.
    hueco(u, .5, 'ladoA', 548, 614, 96, 96, ACC,
      () => icon('ladoA', 596, 662, 54, ACC, { grosor: 1.7 }), { r: 16, filo: false });
    hueco(u, .62, 'ladoB', 800, 614, 96, 96, '#8d9aa0',
      () => icon('ladoB', 848, 662, 54, '#8d9aa0', { grosor: 1.7 }), { r: 16, filo: false });
    chip(0, u, .74, 446, 724, 300, ACC, C.bg);
    chip(1, u, .86, 724, 724, 250, '#56646b', C.bg);
    line([[722, 610], [722, y0 + paso * n - 40]], '#ffffff22', 3, [], easeOut(T(u, .95, .5)));
    for (let k = 0; k < n; k++) {
      const y = y0 + k * paso + 20;
      const p = easeOut(T(u, .9 + k * .26, .45));
      if (p <= 0) continue;
      c.save(); c.globalAlpha *= p;
      write(lab(k + 2), 124, y + 12, 40, '#c3ced4', { w: 500, max: 380, min: 22 });
      line([[124, y + 34], [124 + 356 * p, y + 34]], '#ffffff18', 2);
      c.restore();
      const q = easeOut(T(u, 1.05 + k * .26, .4));
      disk(xA, y, 26 * q, ACC, ACC, 4);
      disk(xB, y, 26, null, '#6c7a81', 4);
    }
    const gana = easeOut(T(u, 1.05 + n * .26 + .2, .5));
    if (gana > .05) {
      c.save(); c.globalAlpha *= gana;
      box(xA - 76, y0 - 60, 152, paso * n + 10, 20, ACC + '18', ACC, 3);
      c.restore();
    }
    pie(u, 2.72, 540, 1640, 900);
  } },

  // R79 · ANTES Y DESPUÉS DIBUJADO.
  // El mismo esquema dos veces: a la izquierda tres piezas sueltas y descolocadas, a la derecha
  // las mismas tres encajadas en una. La flecha barre de izquierda a derecha y, al pasar, el lado
  // derecho adopta su estado y el izquierdo baja a gris.
  // R50 hace esto pero EXIGE DOS FOTOGRAFÍAS. Sin ellas, estas escenas acaban en una plantilla de
  // otra función — que es el fallo medido: 79 % de las sustituciones cambian de significado.
  R79: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    const barre = easeOut(T(u, 1.25, .8));
    panel(u, .2, 80, 620, 420, 620, '#6c7a81', { r: 28 });
    panel(u, .34, 580, 620, 420, 620, ACC, { r: 28 });
    const sueltas = [[196, 790, -.22], [330, 900, .3], [236, 1030, .12]];
    // EL LADO DE ANTES SE APAGA POCO. Bajándolo a la mitad las piezas sueltas desaparecían y la
    // comparación se quedaba coja: hay que seguir viendo de dónde se viene.
    // AQUÍ EL HUECO ES LA PLANTILLA. Un antes y un después piden fotografía más que ninguna otra
    // de la tanda, y por eso lleva los dos. Vacíos, quedan las piezas sueltas y las encajadas, que
    // es como se veía antes — y así sigue sirviendo cuando no hay foto de ninguno de los dos
    // estados, que es justo lo que R50 no puede hacer.
    hueco(u, .62, 'antes', 112, 700, 356, 440, '#93a0a7', () => {
      const a = easeOut(T(u, .6, .55)); if (a <= 0) return;
      c.save(); c.globalAlpha *= a * (1 - .22 * barre);
      for (let i = 0; i < 3; i++) {
        const [x, y, r] = sueltas[i];
        const col = barre > .5 ? '#93a0a7' : '#c3ced4';
        c.save(); c.translate(x, y); c.rotate(r);
        box(-72, -46, 144, 92, 16, '#5a6a7233', col, 3);
        icon('antes', 0, 0, 54, col, { grosor: 1.8 }) || disk(0, 0, 19, null, col, 4);
        c.restore();
      }
      c.restore();
    }, { r: 20, filo: false, travelX: -11, travelY: 8 });
    hueco(u, 1.5, 'despues', 612, 700, 356, 440, ACC, () => {
      const b = easeOut(T(u, 1.5, .7)); if (b <= 0) return;
      c.save(); c.globalAlpha *= b;
      for (let i = 0; i < 3; i++) {
        const y = 800 + i * 110;
        box(668, y, 244, 96, 16, ACC + '24', ACC, 3);
        icon('despues', 790, y + 48, 54, ACC, { grosor: 1.7 });
      }
      escuadras([660, 792, 920, 1114], ACC, easeOut(T(u, 2.0, .45)), 44);
      c.restore();
    }, { r: 20, travelX: 12, travelY: -9 });
    senal([[508, 920], [572, 920]], ACC, easeOut(T(u, 1.2, .45)), 8);
    const s = T(u, 1.2, .9);
    if (s > 0 && s < 1) {
      c.save(); c.globalAlpha *= .5;
      line([[90 + 900 * s, 630], [90 + 900 * s, 1230]], '#ffffff2a', 18);
      c.restore();
    }
    chip(0, u, 2.2, 110, 1290, 360, '#56646b', C.bg);
    chip(1, u, 2.34, 610, 1290, 360, ACC, C.bg);
    pie(u, 2.68, 540, 1620, 900);
  } },

  // R80 · EL RECHAZO QUE LO ORIGINA TODO.
  // Uno se acerca y el otro le cierra la puerta, y de ese portazo sale todo lo que viene después.
  // La flecha va, CHOCA contra la barrera y REBOTA — el rebote es el movimiento que cuenta la
  // historia—, la barrera destella, y de ahí cae una línea hacia abajo: la consecuencia.
  //
  // Sustituye a una plantilla de proporción que se propuso aquí y no se sostenía: `cantidad` es
  // la función MENOS usada del catálogo (16 de 1.388 escenas, 1,2 %) y los guiones de este género
  // a menudo no dicen ni una cifra —el vídeo del que salió esta tanda no tiene ninguna—, así que
  // su mecanismo se quedaba sin nada de lo que tirar.
  //
  // No es R65 (una cadena que funcionaba y se detiene) ni R33 (muchos entrando por un sitio):
  // aquí hay DOS PARTES y una negativa, y la negativa es el origen, no el final.
  R80: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    const choca = easeOut(T(u, 1.15, .42)), rebota = easeOut(T(u, 1.5, .55));
    // El que pide
    pop(u, .45, () => {
      box(110, 740, 300, 320, 26, C.panel, '#ffffff44', 3);
      box(110, 740, 300, 7, 4, '#8d9aa0');
    }, { x: 260, y: 900, from: .93, dy: 26, len: .55 });
    // Las dos partes admiten cara: un rechazo entre dos se entiende mejor con quién es cada uno.
    hueco(u, .6, 'pide', 128, 760, 264, 224, '#c3ced4', () => {
      const a = easeOut(T(u, .62, .5)); if (a <= 0) return;
      c.save(); c.globalAlpha *= a;
      icon('pide', 260, 880, 104, '#c3ced4', { grosor: 1.7 }) || disk(260, 880, 36, null, '#c3ced4', 4);
      c.restore();
    }, { r: 18, filo: false, travelX: 10, travelY: -8 });
    chip(0, u, 1.0, 120, 1086, 280, '#56646b', C.bg);
    // El que rechaza
    pop(u, .8, () => {
      box(668, 700, 302, 400, 26, C.panel2, ACC + '88', 3);
      box(668, 700, 302, 7, 4, ACC);
    }, { x: 819, y: 900, from: .93, dy: 26, len: .55 });
    hueco(u, .92, 'rechaza', 686, 720, 266, 244, ACC, () => {
      const b = easeOut(T(u, .95, .5)); if (b <= 0) return;
      c.save(); c.globalAlpha *= b;
      icon('rechaza', 819, 860, 110, ACC, { grosor: 1.7 }) || disk(819, 860, 38, null, ACC, 4);
      c.restore();
    }, { r: 18, travelX: -10, travelY: -8 });
    // LA BARRERA, y el destello justo al chocar.
    const d = easeOut(T(u, .95, .45));
    if (d > 0) line([[628, 720 - 20 * (1 - d)], [628, 1080 + 20 * (1 - d)]], ACC, 9, [], d);
    const flash = easeOut(T(u, 1.15, .14)) * (1 - easeOut(T(u, 1.34, .3)));
    if (flash > .03) { c.save(); c.globalAlpha *= flash; line([[628, 700], [628, 1100]], C.white, 16); c.restore(); }
    cruz(628, 900, 42, ACC, easeOut(T(u, 1.28, .4)));
    // LA FLECHA QUE VA Y REBOTA. Va hasta la barrera, y al chocar vuelve: ese retroceso es el
    // rechazo dicho sin una palabra.
    if (choca > 0 && rebota < .02) senal([[422, 900], [422 + 190 * choca, 900]], '#c3ced4', 1, 7);
    if (rebota > .02) senal([[608, 900], [608 - 160 * rebota, 900]], ACC, 1, 7);
    chip(1, u, 1.75, 672, 1126, 296, ACC, C.bg);
    // Y DE AHÍ SALE LO QUE VIENE DESPUÉS: la línea cae de la barrera hacia la consecuencia.
    guia([628, 1108], [628, 1300], ACC + 'aa', easeOut(T(u, 2.0, .55)));
    chip(2, u, 2.25, 300, 1330, 480, ACC, C.bg);
    pepitas(430, 1452, 3, ACC, easeOut(T(u, 2.5, .4)), 26);
    pie(u, 2.72, 540, 1600, 900);
  } },
};
