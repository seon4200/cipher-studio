// ── Las diez de este paquete ─────────────────────────────────────────────────────────────────
const defs = {

  // R81 · EL REPLANTEO.
  // El mismo hecho leído al revés. Arriba la lectura primera, que se tacha; en medio el DATO,
  // que no cambia; abajo la lectura nueva, encendida. La gracia está en que el dato es el mismo
  // objeto en pantalla: no se borra ni se vuelve a escribir, sólo cambia lo que lo rodea.
  // No es R60 (allí se desmiente una creencia falsa) ni R64 (allí se matiza al cerrar).
  R81: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    // La lectura que se cae.
    const a = easeOut(T(u, .35, .5));
    if (a > 0) {
      c.save(); c.globalAlpha *= a * (1 - .45 * easeOut(T(u, 1.15, .5)));
      write(lab(0), 540, 712 - 16 * (1 - a), 52, '#93a0a7', { align: 'center', max: 860, min: 28 });
      c.restore();
      line([[200, 694], [200 + 680 * easeOut(T(u, 1.0, .55)), 694]], C.dim, 5);
    }
    // EL DATO. Entra una vez y se queda quieto: es el ancla de la plantilla.
    const b = easeOut(T(u, .75, .7));
    if (b > 0) {
      c.save(); c.globalAlpha *= b;
      write(lab(1), 540, 980 - 12 * (1 - b), 148, C.white,
        { w: 400, fam: 'Editorial', align: 'center', max: 880, min: 58 });
      c.restore();
    }
    line([[330, 1046], [750, 1046]], ACC, 6, [], easeOut(T(u, 1.45, .5)));
    // La lectura nueva, sobre el mismo dato.
    const d = easeOut(T(u, 1.6, .7));
    if (d > 0) {
      c.save(); c.globalAlpha *= d;
      write(lab(2), 540, 1178 - 14 * (1 - d), 58, ACC, { align: 'center', max: 880, min: 30 });
      c.restore();
    }
    // Quien lo dice. Vacío, queda la pastilla con su icono y la escena se sostiene igual.
    hueco(u, 2.05, 'protagonista', 300, 1266, 480, 330, ACC,
      () => { box(300, 1266, 480, 330, 24, C.glass, '#ffffff2e', 3);
              icon('sujeto', 540, 1431, 96, ACC, { grosor: 1.7 }) || disk(540, 1431, 38, null, ACC, 5); },
      { r: 24 });
    pie(u, 2.6, 540, 1690, 900);
  } },

  // R82 · MÁS QUE A, ES B.
  // La redefinición hacia arriba: lo que se tenía por un oficio resulta ser otra cosa mayor.
  // La palabra pequeña arriba NO se tacha —no era mentira, era insuficiente—, sólo se apaga
  // cuando entra la grande. Ésa es toda la diferencia con R60.
  R82: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    const a = easeOut(T(u, .35, .5)), baja = easeOut(T(u, 1.5, .6));
    if (a > 0) {
      c.save(); c.globalAlpha *= a * (1 - .5 * baja);
      write(lab(0), 540, 742 - 14 * (1 - a), 54, '#9fadb4', { align: 'center', max: 820, min: 28 });
      c.restore();
    }
    line([[290, 806], [790, 806]], '#ffffff3a', 3, [], easeOut(T(u, .8, .5)));
    // La escena, de banda, por detrás de la palabra grande. Vacía: franja tramada y ya está.
    hueco(u, 1.1, 'fondo', 90, 896, 900, 620, ACC,
      () => { box(90, 896, 900, 620, 28, C.glass, '#ffffff22', 3); trama(100, 906, 880, 600, ACC + '1e', 30); },
      { r: 28 });
    // Un velo para que la palabra se lea encima de cualquier foto.
    const v = easeOut(T(u, 1.3, .5));
    // A .58 el velo se comía la foto entera y la banda quedaba como una caja gris. Con .32 la
    // imagen se ve y la palabra encima sigue leyéndose.
    if (v > 0) { c.save(); c.globalAlpha *= v * .32; box(90, 896, 900, 620, 28, '#0a0d0f'); c.restore(); }
    const p = easeOut(T(u, 1.55, .8));
    if (p > 0) {
      c.save(); c.globalAlpha *= p;
      write(lab(1), 540, 1230 - 10 * (1 - p), 136, C.white,
        { w: 400, fam: 'Editorial', align: 'center', max: 820, min: 54 });
      c.restore();
    }
    line([[360, 1304], [720, 1304]], ACC, 6, [], easeOut(T(u, 2.25, .5)));
    pie(u, 2.55, 540, 1664, 900);
  } },

  // R83 · DEJA DE X, EMPIEZA Y.
  // El canje imperativo. Las DOS mitades llevan la MISMA maqueta a propósito: así se ve que lo
  // único que cambia es la orden. Arriba lo que se deja, con el aspa; abajo lo que se empieza.
  R83: { col: C.blue, draw(u) {
    const mitad = (d, y, key, i, col, tachada) => {
      hueco(u, d, key, 100, y, 880, 420, col,
        () => { box(100, y, 880, 420, 26, C.glass, '#ffffff22', 3); rejilla(112, y + 12, 856, 396, 46); },
        { r: 26 });
      const v = easeOut(T(u, d + .2, .5));
      if (v > 0) { c.save(); c.globalAlpha *= v * .6; box(100, y, 880, 420, 26, '#0a0d0f'); c.restore(); }
      chip(i, u, d + .3, 140, y + 36, 420, col, C.bg);
      const p = easeOut(T(u, d + .45, .6));
      if (p > 0) {
        c.save(); c.globalAlpha *= p * (tachada ? .62 : 1);
        write(lab(i + 2), 540, y + 288 - 12 * (1 - p), 64, tachada ? '#9fadb4' : C.white,
          { align: 'center', max: 800, min: 32 });
        c.restore();
      }
      // El aspa arranca POR DEBAJO de la pastilla: empezando en y+70 le cruzaba el rótulo por
      // encima y lo partía. Tacha el texto, que es lo que se deja, no la etiqueta que lo nombra.
      if (tachada) aspas([180, y + 132, 900, y + 392], C.dim, easeOut(T(u, d + .95, .55)), 7);
    };
    costura(u, .3, ACC);
    // La mitad que se deja va en gris PLOMO, no en C.dim: sobre la pastilla, el texto oscuro
    // de `chip` sobre C.dim no se leía.
    mitad(.3, 600, 'vieja', 0, '#7f8d94', true);
    // La flecha del canje: de lo que se deja a lo que se empieza.
    senal([[540, 1046], [540, 1104]], ACC, easeOut(T(u, 1.35, .45)), 7);
    mitad(1.5, 1120, 'nueva', 1, ACC, false);
    pie(u, 2.7, 540, 1650, 900);
  } },

  // R84 · LO QUE SIEMPRE VUELVE.
  // Un patrón que reaparece tramo tras tramo. No es P06 (hitos distintos en una línea): aquí
  // es LA MISMA marca la que sale en todas las franjas, dibujada igual, para que se lea que
  // vuelve. Cuántas franjas salen lo dice cuántos rótulos de época vengan escritos.
  R84: { col: C.gold, draw(u) {
    costura(u, .3, ACC);
    const epocas = [0, 1, 2].filter(i => lab(i));
    const n = Math.max(2, epocas.length);
    const alto = 268, hueco0 = 616, sep = 28;
    for (let k = 0; k < n; k++) {
      const y = hueco0 + k * (alto + sep), d = .35 + k * .42;
      const p = easeOut(T(u, d, .55)); if (p <= 0) continue;
      c.save(); c.globalAlpha *= p;
      box(100, y, 880, alto, 24, C.glass, '#ffffff22', 3);
      c.restore();
      // la imagen de esa época
      hueco(u, d + .1, 'ep' + (k + 1), 118, y + 18, 300, alto - 36, ACC,
        () => { box(118, y + 18, 300, alto - 36, 18, '#ffffff0d', '#ffffff24', 2);
                trama(126, y + 26, 284, alto - 52, ACC + '1a', 22); }, { r: 18, filo: false });
      // el rótulo de la época
      const q = easeOut(T(u, d + .2, .5));
      if (q > 0) {
        c.save(); c.globalAlpha *= q;
        write(lab(k), 452, y + 118, 46, '#cdd7dc', { max: 390, min: 24 });
        c.restore();
      }
      // LA MISMA MARCA, dibujada igual en todas. Es el argumento de la plantilla.
      const m = easeOut(T(u, d + .34, .5));
      if (m > 0) {
        icon('marca', 880, y + alto / 2, 92, ACC, { grosor: 2 })
          || (disk(880, y + alto / 2, 42 * m, null, ACC, 5), disk(880, y + alto / 2, 16 * m, ACC));
      }
    }
    // La costura vertical que las cose: lo que las hace la misma cosa y no tres sueltas.
    line([[880, 650], [880, hueco0 + (n - 1) * (alto + sep) + alto - 34]], ACC + '66', 3, [10, 13],
      easeOut(T(u, 2.0, .6)));
    pie(u, 2.6, 540, 1690, 900);
  } },

  // R85 · EL LUGAR SEÑALADO.
  // Situar un hecho en un sitio. **No lleva silueta de ningún país**: una silueta real ataría
  // la plantilla a un tema y rompe la regla de que toda plantilla valga para cualquier vídeo.
  // Lo que hace de mapa es el campo con retícula; el punto y el rótulo ponen el resto.
  R85: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    panel(u, .22, 90, 600, 900, 560, ACC, { r: 30 });
    if (easeOut(T(u, .22, .55)) > .5) rejilla(102, 612, 876, 536, 52);
    // las dos reglas del borde: dan escala sin decir ninguna cifra
    const r = easeOut(T(u, .6, .5));
    if (r > 0) { c.save(); c.globalAlpha *= r; regla(126, 650, 440, 6, '#ffffff44', 18); c.restore(); }
    const px = 430, py = 912;
    // Otros puntos del campo, apagados, y el trazo que lleva hasta el que importa. Sin ellos el
    // recuadro se quedaba vacío y no se leía como un sitio, sino como una caja con una chincheta.
    const otros = [[214, 760], [330, 1062], [628, 742], [742, 1020], [856, 856]];
    const op = easeOut(T(u, .7, .6));
    if (op > 0) {
      c.save(); c.globalAlpha *= op * .55;
      for (const [ox, oy] of otros) { disk(ox, oy, 9, '#6d7b82'); disk(ox, oy, 18, null, '#ffffff1f', 2); }
      c.restore();
    }
    line([[214, 760], [330, 1062], [430, 912], [628, 742], [742, 1020], [856, 856]],
      '#ffffff26', 3, [9, 12], easeOut(T(u, .78, .7)));
    chincheta(px, py, 26, ACC, easeOut(T(u, .95, .6)), u);
    const nom = easeOut(T(u, 1.25, .5));
    if (nom > 0) {
      c.save(); c.globalAlpha *= nom;
      write(lab(0), px + 56, py + 14, 50, C.white, { max: 460, min: 26 });
      c.restore();
    }
    // del punto cuelga la foto del sitio
    guia([px, py + 34], [640, 1216], ACC + '88', easeOut(T(u, 1.55, .5)));
    hueco(u, 1.75, 'lugar', 300, 1240, 480, 356, ACC,
      () => { box(300, 1240, 480, 356, 24, C.glass, '#ffffff26', 3);
              icon('sitio', 540, 1418, 96, ACC, { grosor: 1.7 }) || disk(540, 1418, 38, null, ACC, 5); },
      { r: 24 });
    pie(u, 2.55, 540, 1690, 900);
  } },

  // R86 · LA PANTALLA DEL APARATO.
  // La interfaz como sujeto de la frase. El marco es GEOMETRÍA, no un móvil dibujado: un
  // aparato concreto —una marca, un botón reconocible— ataría la plantilla a un tema.
  R86: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    marco(286, 596, 508, 940, ACC, easeOut(T(u, .3, .6)));
    hueco(u, .62, 'pantalla', 310, 648, 460, 844, ACC,
      () => { box(310, 648, 460, 844, 22, '#0d1316', '#ffffff1c', 2);
              rejilla(322, 660, 436, 820, 54);
              icon('contenido', 540, 1070, 120, ACC + 'aa', { grosor: 1.6 })
                || box(400, 1010, 280, 120, 16, null, ACC + '55', 4); },
      { r: 22, filo: false });
    // la barra de estado y la de abajo: dos trazos, y ya se lee como pantalla
    const b = easeOut(T(u, .95, .5));
    if (b > 0) {
      c.save(); c.globalAlpha *= b * .7;
      line([[352, 690], [500, 690]], '#ffffff66', 5);
      line([[470, 1456], [610, 1456]], '#ffffff66', 6);
      c.restore();
    }
    chip(0, u, 1.5, 300, 1572, 480, ACC, C.bg);
    pie(u, 2.5, 540, 1716, 900);
  } },

  // R87 · EL GESTO SOBRE LA PANTALLA.
  // Un dedo que hace algo concreto. Comparte el marco con R86 a propósito —son la misma
  // familia de aparato—, pero aquí el sujeto es el GESTO: la anilla de contacto y la flecha
  // que dice hacia dónde. Sin la anilla esto sería R86 otra vez.
  R87: { col: C.orange, draw(u) {
    costura(u, .3, ACC);
    marco(286, 578, 508, 900, ACC, easeOut(T(u, .28, .6)));
    hueco(u, .58, 'pantalla', 310, 628, 460, 806, ACC,
      () => { box(310, 628, 460, 806, 22, '#0d1316', '#ffffff1c', 2); rejilla(322, 640, 436, 782, 54); },
      { r: 22, filo: false });
    // un velo bajo el gesto: sobre una captura cualquiera, la anilla tiene que verse igual
    const v = easeOut(T(u, .9, .5));
    if (v > 0) { c.save(); c.globalAlpha *= v * .38; box(310, 628, 460, 806, 22, '#070b0d'); c.restore(); }
    const gx = 540, gy = 1030;
    // la flecha del movimiento: nace en el punto de contacto
    senal([[gx, gy], [gx, gy - 190]], ACC, easeOut(T(u, 1.45, .55)), 7);
    anilla(gx, gy, 46, ACC, easeOut(T(u, 1.05, .5)), u);
    // la yema: un arco, no una mano dibujada
    const y2 = easeOut(T(u, 1.2, .5));
    if (y2 > 0) {
      c.save(); c.globalAlpha *= y2 * .9;
      c.beginPath(); c.arc(gx, gy + 128, 76, Math.PI * 1.08, Math.PI * 1.92);
      c.strokeStyle = C.white; c.lineWidth = 7; c.lineCap = 'round'; c.stroke();
      c.restore();
    }
    chip(0, u, 1.75, 300, 1520, 480, ACC, C.bg);
    pie(u, 2.5, 540, 1700, 900);
  } },

  // R88 · LA REJILLA CON UN CRUCE.
  // Una malla donde lo que importa es dónde se cruzan una fila y una columna.
  // No es R41: aquello es una matriz SEMÁNTICA de 2×2 (urgente/importante). Esto es una malla
  // física con un punto marcado, y por eso se describen con palabras distintas — si se
  // parecieran en la descripción, Jev dudaría entre las dos.
  R88: { col: C.blue, draw(u) {
    costura(u, .3, ACC);
    panel(u, .22, 90, 600, 900, 660, ACC, { r: 30 });
    const p = easeOut(T(u, .4, .9));
    malla(150, 648, 780, 564, 9, 7, 5, 3, ACC, p, u);
    chip(0, u, 1.5, 120, 1288, 380, ACC, C.bg);
    guia([624, 1230], [540, 1360], ACC + '88', easeOut(T(u, 1.7, .5)));
    hueco(u, 1.9, 'cruce', 300, 1382, 480, 300, ACC,
      () => { box(300, 1382, 480, 300, 24, C.glass, '#ffffff26', 3);
              icon('cruce', 540, 1532, 92, ACC, { grosor: 1.8 }) || anilla(540, 1532, 40, ACC, 1, u); },
      { r: 24 });
    pie(u, 2.65, 540, 1750, 900);
  } },

  // R89 · DEL CASO AL SISTEMA.
  // Abrir el plano: de un caso suelto al conjunto que lo contiene. Es LO CONTRARIO de P03,
  // que va del conjunto al detalle, y por eso las escuadras se ABREN en vez de cerrarse.
  R89: { col: C.gold, draw(u) {
    costura(u, .3, ACC);
    // el caso, encuadrado estrecho
    hueco(u, .35, 'caso', 390, 616, 300, 282, ACC,
      () => { box(390, 616, 300, 282, 20, C.glass, '#ffffff26', 3);
              icon('caso', 540, 757, 86, ACC, { grosor: 1.8 }) || disk(540, 757, 34, null, ACC, 5); },
      { r: 20 });
    // las escuadras se abren del caso hacia fuera: ése es el movimiento entero
    const ab = easeOut(T(u, .95, .8));
    const x0 = 390 - 300 * ab, x1 = 690 + 300 * ab, y0 = 616 - 10 * ab, y1 = 898 + 86 * ab;
    escuadras([Math.max(70, x0), y0, Math.min(1010, x1), y1], ACC, easeOut(T(u, .9, .5)), 56);
    chip(0, u, .75, 120, 930, 360, C.dim, C.bg);
    senal([[540, 1026], [540, 1086]], ACC, easeOut(T(u, 1.55, .45)), 7);
    // el conjunto que lo contenía
    hueco(u, 1.75, 'conjunto', 90, 1108, 900, 440, ACC,
      () => { box(90, 1108, 900, 440, 26, C.glass, '#ffffff22', 3); rejilla(102, 1120, 876, 416, 48); },
      { r: 26 });
    chip(1, u, 2.25, 600, 1570, 380, ACC, C.bg);
    pie(u, 2.7, 540, 1736, 900);
  } },

  // R90 · YA ESTÁ EN TODAS PARTES.
  // Algo que dejó de ser noticia porque está en todos lados. Es lo contrario de `campo` (R63),
  // donde unos pocos destacan entre muchos: aquí lo raro es el que NO lo lleva.
  // Vecina de R60, pero al revés: R60 muestra una creencia extendida PARA TACHARLA; ésta
  // afirma la extensión y no la desmiente.
  R90: { col: C.teal, draw(u) {
    costura(u, .3, ACC);
    panel(u, .22, 90, 600, 900, 580, ACC, { r: 30 });
    // cuántas quedan sin la marca lo dice el rótulo; si no dice número, dos.
    const sin = cifraDe(1, 2);
    teselas(126, 636, 828, 508, 6, 4, sin, ACC, easeOut(T(u, .45, .95)));
    chip(0, u, .55, 120, 1216, 400, ACC, C.bg);
    chip(1, u, 1.85, 580, 1216, 380, C.dim, C.bg);
    hueco(u, 2.0, 'muestra', 300, 1314, 480, 300, ACC,
      () => { box(300, 1314, 480, 300, 24, C.glass, '#ffffff26', 3);
              icon('cosa', 540, 1464, 92, ACC, { grosor: 1.8 }) || visto(540, 1464, 44, ACC, 1); },
      { r: 24 });
    pie(u, 2.6, 540, 1700, 900);
  } },

};
