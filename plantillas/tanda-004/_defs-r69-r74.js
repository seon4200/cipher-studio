// ── Las seis de este paquete ─────────────────────────────────────────────────────────────────
const defs = {

  // R69 · LA CITA QUE AVANZA.
  // La frase citada entera, revelándose línea a línea, con la última encendida y las anteriores
  // en penumbra. La barra de acento a la izquierda marca cuál está viva. Las comillas son un
  // SIGNO, no texto de ejemplo. Al pie, quién lo dijo.
  // No es P35: aquello es un documento con fotografía; esto es una frase dicha.
  R69: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    panel(u, .22, 90, 600, 900, 790, ACC, { r: 30 });
    if (easeOut(T(u, .22, .55)) > .5) rejilla(100, 610, 880, 770, 46);
    pop(u, .4, () => write('“', 172, 800, 190, ACC + '66', { w: 400, fam: 'Editorial', max: 220 }),
      { x: 190, y: 760, from: .82, dy: 18, len: .5 });
    // LA ÚLTIMA LÍNEA VIVA NO SE APAGA. Se apaga una línea cuando entra la SIGUIENTE, y la
    // última no tiene siguiente: sin esta excepción se apagaban las cuatro y no quedaba ninguna
    // encendida, que es justo lo que la plantilla tiene que enseñar.
    const cuantas = [0, 1, 2, 3].filter(i => lab(i)).length;
    let fila = 0;
    for (let i = 0; i < 4; i++) {
      const s = lab(i); if (!s) continue;
      const ultima = fila === cuantas - 1;
      const d = .62 + fila * .4, p = easeOut(T(u, d, .5)), sig = easeOut(T(u, d + .4, .5));
      const viva = ultima || sig <= .4;
      const y = 880 + fila * 124;
      if (p > 0) {
        c.save(); c.globalAlpha *= p;
        write(s, 206, y - 14 * (1 - p), 56, viva ? C.white : '#73818a', { w: viva ? 600 : 500, max: 690, min: 28 });
        c.restore();
        if (viva) line([[170, y - 46], [170, y + 14]], ACC, 7, [], p);
      }
      fila++;
    }
    line([[206, 1442], [206 + 190 * easeOut(T(u, 2.2, .5)), 1442]], ACC + 'aa', 4);
    // El hueco es el retrato de quien lo dijo. Vacío, queda el icono de siempre.
    hueco(u, 2.28, 'autor', 198, 1468, 128, 128, ACC,
      () => { icon('voz', 262, 1532, 72, ACC, { grosor: 1.7 }) || disk(262, 1532, 26, null, ACC, 4); },
      { r: 18, filo: false });
    chip(4, u, 2.4, 352, 1498, 420, ACC, C.bg);
    pie(u, 2.7, 540, 1680, 900);
  } },

  // R70 · EL REMATE DE LA CITA.
  // La última parte sola, grande y centrada, porque es el golpe. Arriba la cita previa reducida
  // y tenue, que se apaga un poco más cuando entra el remate. Entra con pausa y SIN rebote: un
  // rebote le quitaría el peso. Va siempre con R69 — el tope de repetición es 2, así que una
  // cita de cuatro trozos no cabe en una sola plantilla.
  R70: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    const a = easeOut(T(u, .35, .5)), baja = easeOut(T(u, 1.15, .6));
    if (a > 0) {
      c.save(); c.globalAlpha *= a * (1 - .28 * baja);
      write(lab(0), 540, 700, 44, '#a9b5bb', { w: 400, fam: 'Editorial', align: 'center', max: 820, min: 24 });
      c.restore();
    }
    line([[300, 764], [780, 764]], '#ffffff33', 3, [], easeOut(T(u, .55, .5)));
    // Las comillas van FUERA del ancho del remate (máximo 660, o sea de 210 a 870): puestas más
    // adentro se montaban encima de la última palabra.
    const b = easeOut(T(u, 1.0, .6));
    if (b > 0) {
      c.save(); c.globalAlpha *= b * .45;
      write('“', 118, 1062, 200, ACC, { w: 400, fam: 'Editorial', max: 220 });
      write('”', 898, 1248, 200, ACC, { w: 400, fam: 'Editorial', max: 220 });
      c.restore();
    }
    const p = easeOut(T(u, 1.2, .8));
    if (p > 0) {
      c.save(); c.globalAlpha *= p;
      write(lab(1), 540, 1130 - 10 * (1 - p), 130, C.white,
        { w: 400, fam: 'Editorial', align: 'center', max: 660, min: 52 });
      c.restore();
    }
    line([[345, 1218], [735, 1218]], ACC, 6, [], easeOut(T(u, 1.95, .55)));
    // Bajo el remate, la escena. Vacío, quedan las tres pepitas y el remate se sostiene solo:
    // es lo que esta plantilla necesita, aire y tamaño.
    hueco(u, 2.1, 'escena', 230, 1296, 620, 232, ACC,
      () => pepitas(466, 1320, 3, ACC, easeOut(T(u, 2.3, .4)), 26), { r: 24 });
    pie(u, 2.6, 540, 1640, 900);
  } },

  // R71 · SUBIR A TODOS BORRA LA DIFERENCIA.
  // Cuatro bajos y dos altos. Los bajos CRECEN hasta la altura de los altos, y al igualarse los
  // altos pierden el acento: ya no destacan. La línea punteada que marcaba la diferencia, y la
  // llave que la medía, se desvanecen al cerrarse el hueco.
  // No es R44 (dos fuerzas opuestas) ni R63 (una proporción): aquí nadie pierde, todos suben.
  R71: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    panel(u, .2, 80, 600, 920, 800, ACC, { r: 30 });
    if (easeOut(T(u, .2, .55)) > .5) rejilla(90, 610, 900, 780, 46);
    // La escena de la que se habla, en banda, por encima de las columnas. Sin foto no se dibuja
    // nada: las columnas ya cuentan la historia solas.
    hueco(u, .34, 'escena', 100, 614, 880, 148, ACC, null, { r: 22 });
    const base = 1330, bajo = 290, alto = 540;
    const sube = easeOut(T(u, 1.3, .85)), apaga = easeOut(T(u, 2.0, .55));
    const xs = [162, 298, 434, 570, 706, 842], esAlto = [0, 0, 0, 0, 1, 1];
    for (let i = 0; i < 6; i++) {
      const p = easeOut(T(u, .5 + i * .09, .5)); if (p <= 0) continue;
      const h = esAlto[i] ? alto : bajo + (alto - bajo) * sube;
      const col = esAlto[i] ? (apaga > .5 ? '#6c7a81' : ACC) : (sube > .55 ? ACC : '#56646b');
      c.save(); c.globalAlpha *= p;
      box(xs[i] - 42, base - h * p, 84, h * p, 14, col + '26', col, 3);
      icon('sujeto', xs[i], base - h * p - 46, 54, col, { grosor: 1.8 })
        || disk(xs[i], base - h * p - 46, 19, null, col, 4);
      c.restore();
    }
    line([[110, base], [970, base]], '#ffffff4d', 4);
    const d = easeOut(T(u, 1.0, .5)) * (1 - sube);
    if (d > .03) {
      c.save(); c.globalAlpha *= d;
      line([[120, base - alto], [950, base - alto]], ACC + 'aa', 3, [12, 14]);
      llave(968, base - alto, base - bajo, ACC, 1, -28);
      c.restore();
    }
    chip(0, u, 2.15, 130, 1400, 350, '#56646b', C.bg);
    chip(1, u, 2.35, 600, 1400, 350, ACC, C.bg);
    pie(u, 2.65, 540, 1610, 900);
  } },

  // R72 · LO QUE DESTACABA SE VUELVE EL SUELO.
  // Dos niveles rotulados. El de arriba BAJA hasta el de abajo y se queda ahí: lo excepcional
  // pasa a ser el punto de partida. Aterriza sin rebote y suelta un destello corto, porque el
  // golpe es el mensaje. La regla de la izquierda da la escala sin escribir ni una cifra.
  // No es R37: allí se cede una prioridad por otra; aquí un nivel entero se hunde.
  R72: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    panel(u, .2, 100, 620, 880, 780, ACC, { r: 30 });
    if (easeOut(T(u, .2, .55)) > .5) trama(110, 630, 860, 760, '#ffffff12', 30);
    regla(152, 700, 620, 6, '#ffffff70', 28);
    const yTecho = 772, ySuelo = 1232, cae = easeOut(T(u, 1.25, .95));
    const y = yTecho + (ySuelo - 16 - yTecho) * cae;
    line([[210, ySuelo], [940, ySuelo]], '#ffffff66', 5, [], easeOut(T(u, .5, .5)));
    // EL FANTASMA DE DONDE ESTABA. Sin él, cuando la caída termina el panel se ve vacío y no se
    // entiende qué ha pasado: hace falta ver el nivel que se abandonó.
    const g = easeOut(T(u, .8, .5)) * cae;
    if (g > .03) {
      c.save(); c.globalAlpha *= g * .85;
      line([[210, yTecho], [940, yTecho]], ACC + '77', 3, [13, 15]);
      c.restore();
    }
    const p = easeOut(T(u, .8, .5));
    if (p > 0) {
      line([[210, y], [210 + 730 * p, y]], ACC, 8);
      disk(210 + 730 * p, y, 11, ACC);
      // El asunto viaja con el nivel que cae. Sin icono queda sólo el punto, como antes.
      icon('sujeto', 210 + 730 * p, y - 52, 58, ACC, { grosor: 1.8 });
    }
    const f = easeOut(T(u, 2.25, .22)) * (1 - easeOut(T(u, 2.5, .35)));
    if (f > .03) { c.save(); c.globalAlpha *= f; line([[210, y], [940, y]], C.white, 12); c.restore(); }
    guia([978, yTecho], [978, y], ACC + '99', easeOut(T(u, 1.25, .8)));
    chip(0, u, 1.0, 230, yTecho - 96, 420, ACC, C.bg);
    chip(1, u, 2.4, 230, ySuelo + 48, 420, '#56646b', C.bg);
    // Debajo del suelo nuevo, aquello de lo que se habla. Vacío no se dibuja: la caída basta.
    hueco(u, 2.55, 'asunto', 170, 1358, 740, 168, ACC, null, { r: 22 });
    pie(u, 2.86, 540, 1640, 900);
  } },

  // R73 · LA CONCESIÓN ANTES DEL GIRO.
  // Se concede el lado bueno —pequeño, cerrado, con su visto— y la frase gira hacia el pero, que
  // entra mayor y abierto y empuja un poco al primero sin taparlo. El giro lo dice una FLECHA,
  // no la palabra «pero»: un texto que Cipher no escribe saldría con las palabras del ejemplo.
  // No es R29: allí hay una regla con su excepción; aquí no hay regla, hay una cesión retórica.
  R73: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    const empuja = easeOut(T(u, 1.4, .6)) * 16;
    c.save(); c.translate(-empuja, 0);
    pop(u, .45, () => {
      box(122, 764, 326, 300, 26, C.panel, '#ffffff55', 3);
      box(122, 764, 326, 7, 4, '#8d9aa0');
    }, { x: 285, y: 914, from: .93, dy: 26, len: .55 });
    // El hueco de lo que se concede. Vacío, su icono de siempre.
    hueco(u, .58, 'concedido', 142, 784, 286, 186, '#8d9aa0', () => {
      const q = easeOut(T(u, .62, .5));
      if (q <= 0) return;
      c.save(); c.globalAlpha *= q;
      icon('concedido', 285, 876, 94, '#8d9aa0', { grosor: 1.7 })
        || disk(285, 876, 33, null, '#8d9aa0', 4);
      c.restore();
    }, { r: 18, filo: false });
    visto(285, 1004, 33, '#8d9aa0', easeOut(T(u, 1.0, .45)));
    c.restore();
    chip(0, u, 1.2, 134, 1094, 300, '#56646b', C.bg);
    panel(u, 1.4, 524, 698, 440, 430, ACC, { r: 30 });
    if (easeOut(T(u, 1.4, .55)) > .5) rejilla(534, 708, 420, 410, 44);
    // El hueco del giro. Es mayor que el de la concesión: el peso tiene que verse también aquí.
    hueco(u, 1.56, 'giro', 550, 722, 388, 212, ACC, () => {
      const r = easeOut(T(u, 1.62, .5));
      if (r <= 0) return;
      c.save(); c.globalAlpha *= r;
      icon('giro', 744, 862, 132, ACC, { grosor: 1.6 }) || disk(744, 862, 46, null, ACC, 5);
      c.restore();
    }, { r: 20 });
    // El giro pesa más, y eso tiene que verse: tres reglas bajo el icono le dan cuerpo al bloque
    // grande. Sin ellas el panel queda vacío y los dos lados parecen pesar igual.
    for (let k = 0; k < 3; k++) {
      const q = easeOut(T(u, 1.74 + k * .1, .4));
      line([[586 + k * 18, 978 + k * 34], [900 - k * 18, 978 + k * 34]], ACC + (k ? '66' : 'cc'), k ? 4 : 6, [], q);
    }
    escuadras([534, 708, 954, 1118], ACC, easeOut(T(u, 2.0, .45)), 46);
    chip(1, u, 1.9, 544, 1158, 400, ACC, C.bg);
    senal([[462, 912], [494, 912], [494, 986], [534, 986]], ACC, easeOut(T(u, 2.15, .5)), 6);
    pie(u, 2.6, 540, 1620, 900);
  } },

  // R74 · TODOS IGUALES.
  // Doce teselas idénticas: el mismo gris, el mismo contorno, el mismo icono, y NINGUNA con el
  // acento. Entran TODAS A LA VEZ, no escalonadas, porque la simultaneidad es el mensaje; un
  // escalonado haría que la última pareciese la importante. El barrido las recorre sin destacar
  // a ninguna. Las teselas llevan el acento a muy baja opacidad para que siga siendo
  // recoloreable, pero igual en las doce.
  // Es lo CONTRARIO de R56, que cuelga la que se sale de la norma.
  R74: { col: C.gold, draw(u) {
    costura(u, .3, ACC);
    panel(u, .2, 80, 600, 920, 756, '#6c7a81', { r: 30, filo: false });
    // La escena en banda arriba. Las teselas bajan a TRES filas para dejarle sitio; nueve siguen
    // diciendo «todas iguales» igual de bien que doce, y sin foto la banda no se dibuja.
    hueco(u, .34, 'escena', 100, 612, 880, 156, ACC, null, { r: 22 });
    const cols = 3, filas = 3, w = 272, h = 148, x0 = 112, y0 = 792;
    const ancho = cols * (w + 18) - 18, altura = filas * (h + 16) - 16;
    const p = easeOut(T(u, .62, .6));
    if (p > 0) {
      c.save(); c.globalAlpha *= p;
      for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
        const x = x0 + i * (w + 18), y = y0 + j * (h + 16);
        box(x, y, w, h, 20, ACC + '1c', '#ffffff2a', 3);
        icon('repetido', x + w / 2, y + h / 2, 82, '#8d9aa0', { grosor: 1.7 })
          || disk(x + w / 2, y + h / 2, 29, null, '#8d9aa0', 4);
      }
      c.restore();
    }
    const b = T(u, 1.5, 1.15);
    if (b > 0 && b < 1) {
      c.save(); c.beginPath(); c.roundRect(x0, y0, ancho, altura, 20); c.clip();
      line([[x0, y0 + altura * b], [x0 + ancho, y0 + altura * b]], '#ffffff1e', 26);
      c.restore();
    }
    // LOS RÓTULOS VAN APILADOS, no en fila. En fila, tres de ellos no caben en 920 px: `chip`
    // crece hasta caber el texto y los tres se montaban unos sobre otros y salían cortados.
    for (let i = 0; i < 3; i++) chip(i, u, 2.2 + i * .12, 190, 1296 + i * 76, 700, '#56646b', C.bg);
    pie(u, 2.75, 540, 1596, 900);
  } },
};
