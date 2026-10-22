'use strict';
// UN ICONO EN LUGAR DE UNA FIGURA GENERICA, Y NUNCA UN AGUJERO.
//
// Quince de las sesenta plantillas no llevan hueco de foto, y no deben llevarlo: hablan de ideas
// -- una regla, un cuello de botella, dos fuerzas tirando -- y de una idea no hay fotografia.
// Buscarla produce relleno. El precio era que dibujaban SIEMPRE la misma geometria, hablase el
// guion de lo que hablase. MEDIDO en un video real: 10 de 32 escenas eran diagramas, descritos
// como "genericos, no comunican nada".
//
// Un icono si alude al tema, no cuesta nada y siempre esta. Pero quien elige el nombre es un
// MODELO, asi que va a pedir nombres que no existen y nombres que lucide renombro. Lo que se fija
// aqui es que eso NUNCA deje un agujero: un nombre desconocido cae en la figura de siempre, y un
// nombre viejo (`alert-triangle`) resuelve al nuevo en vez de no dibujarse.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const PKG = path.join(RAIZ, 'plantillas', 'tanda-001', 'packages', 'r29-r48');
const { dibujarIcono, nodosDe } = require(path.join(PKG, 'dibujar-icono.js'));
const CAT = JSON.parse(fs.readFileSync(path.join(PKG, 'iconos.json'), 'utf8'));

// ── Un lienzo de mentira que apunta lo que le piden ──────────────────────────────────────────
// Asi se puede comprobar el dibujo sin @napi-rs/canvas, que no esta en el repo.
function lienzoFalso() {
  const hechos = [];
  const apunta = n => (...a) => hechos.push([n, ...a]);
  return {
    hechos,
    ctx: {
      save: apunta('save'), restore: apunta('restore'), beginPath: apunta('beginPath'),
      translate: apunta('translate'), scale: apunta('scale'), stroke: apunta('stroke'),
      arc: apunta('arc'), ellipse: apunta('ellipse'), rect: apunta('rect'), roundRect: apunta('roundRect'),
      moveTo: apunta('moveTo'), lineTo: apunta('lineTo'), closePath: apunta('closePath'),
      arcTo: apunta('arcTo'), fill: apunta('fill'),
      strokeStyle: '', fillStyle: '', lineWidth: 0, lineCap: '', lineJoin: '', globalAlpha: 1,
    },
    P2D: class { constructor(d) { this.d = d; } },
  };
}

test('un nombre del catálogo se dibuja; uno inventado NO toca el lienzo', () => {
  const a = lienzoFalso();
  assert.equal(dibujarIcono(a.ctx, a.P2D, CAT, 'graduation-cap', 0, 0, 100), true);
  assert.ok(a.hechos.some(h => h[0] === 'stroke'), 'un icono que no traza nada no se ve');

  const b = lienzoFalso();
  assert.equal(dibujarIcono(b.ctx, b.P2D, CAT, 'no-existe-este-icono', 0, 0, 100), false);
  assert.equal(b.hechos.length, 0,
    'si no hay icono no se puede haber tocado el lienzo: quien llama dibuja su figura de siempre');
});

test('save y restore cuadran: un icono no puede dejar el lienzo girado para el resto de la escena', () => {
  const a = lienzoFalso();
  dibujarIcono(a.ctx, a.P2D, CAT, 'bell', 10, 20, 80);
  const saves = a.hechos.filter(h => h[0] === 'save').length;
  const restores = a.hechos.filter(h => h[0] === 'restore').length;
  assert.equal(saves, restores);
  assert.equal(saves, 1);
});

test('el icono queda donde se pide y al tamaño que se pide', () => {
  const a = lienzoFalso();
  dibujarIcono(a.ctx, a.P2D, CAT, 'bell', 300, 400, 120);
  assert.deepEqual(a.hechos.find(h => h[0] === 'translate'), ['translate', 300, 400]);
  // lucide dibuja en una caja de 24; para 120 px el factor es 5.
  assert.deepEqual(a.hechos.find(h => h[0] === 'scale'), ['scale', 5, 5]);
});

test('los nombres ANTIGUOS de lucide resuelven al nuevo en lugar de perderse', () => {
  // lucide renombro 205 iconos y dejo el nombre viejo como alias. El director los pedira, porque
  // es lo que aprendio: sin esto, `alert-triangle` no dibujaria nada y nadie se enteraria.
  assert.ok(Object.keys(CAT.alias).length >= 200, 'faltan los alias en el catálogo');
  for (const [viejo, nuevo] of [['alert-triangle', 'triangle-alert'], ['activity-square', 'square-activity']]) {
    assert.deepEqual(nodosDe(CAT, viejo), nodosDe(CAT, nuevo), viejo + ' debería resolver a ' + nuevo);
  }
  // Un alias nunca puede apuntar a un icono que no existe.
  for (const destino of Object.values(CAT.alias)) assert.ok(CAT.iconos[destino], 'alias roto: ' + destino);
});

test('están los iconos corrientes que el extractor anterior se dejaba', () => {
  // El catálogo se sacaba con una expresión regular y perdía los iconos que lucide escribe en UNA
  // línea. Faltaba `check` -- el icono de "sí" -- sin que nada avisara.
  for (const n of ['check', 'x', 'plus', 'minus', 'clock', 'eye', 'bell', 'flag', 'repeat'])
    assert.ok(nodosDe(CAT, n), 'falta del catálogo: ' + n);
  assert.ok(Object.keys(CAT.iconos).length > 1500);
});

test('cada ranura declarada en el índice tiene su rol y es OPCIONAL', () => {
  const indice = JSON.parse(fs.readFileSync(
    path.join(RAIZ, 'plantillas', 'tanda-001', 'metadata', 'indice-plantillas.json'), 'utf8'));
  const conIconos = indice.templates.filter(t => (t.iconSlots || []).length);
  assert.equal(conIconos.length, 15, 'las 15 plantillas sin hueco de foto deben tener ranura de icono');

  for (const t of indice.templates) {
    for (const r of t.iconSlots || []) {
      assert.equal(r.kind, 'icon');
      // Obligatoria significaria que una escena sin icono esta rota, y no lo esta: se dibuja igual.
      assert.equal(r.required, false, t.id + ': una ranura de icono no puede ser obligatoria');
      assert.ok(r.role && r.role.length > 10, t.id + ': el rol es lo que lee el director para elegir');
      assert.equal(r.path, 'icons.' + r.bindingKey);
    }
    // Una plantilla con hueco de foto NO lleva iconos: ahí la foto es la que habla del tema.
    if ((t.imageSlots || []).length) assert.equal((t.iconSlots || []).length, 0, t.id);
  }
});

test('los presets NO traen iconos: un icono fijo sería un objeto fijo en todos los vídeos', () => {
  const dir = path.join(RAIZ, 'plantillas', 'tanda-001', 'presets');
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
    const p = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const escena of p.scenes) assert.equal(escena.icons, undefined, f + ' trae iconos fijos');
  }
});

// ── Render de verdad ─────────────────────────────────────────────────────────────────────────
// Necesita @napi-rs/canvas, que no esta en el repo (los demas tests lo simulan). Si no aparece se
// salta: es una comprobacion EXTRA, no la unica.
function buscarCanvas() {
  const candidatos = [];
  if (process.env.CIPHER_CANVAS) candidatos.push(process.env.CIPHER_CANVAS);
  const lib = path.join(process.env.APPDATA || '', 'cipher-studio', 'visuals-library', 'versions');
  if (fs.existsSync(lib)) for (const v of fs.readdirSync(lib)) candidatos.push(path.join(lib, v, 'node_modules'));
  return candidatos.find(d => fs.existsSync(path.join(d, '@napi-rs', 'canvas', 'package.json'))) || null;
}

const canvasDir = buscarCanvas();
test('en el motor real: con icono cambia el dibujo, con un nombre inventado sale lo de siempre',
  { skip: canvasDir ? false : 'sin @napi-rs/canvas instalado' }, () => {
  const vm = require('node:vm');
  const { createCanvas, Image, Path2D } = require(path.join(canvasDir, '@napi-rs', 'canvas'));
  const ICONOS = CAT;

  const pintar = icons => {
    const canvas = createCanvas(1080, 1920);
    const ctx = { console, Image, Path2D, ICONOS, dibujarIcono,
      document: { getElementById: () => canvas, createElement: () => createCanvas(1080, 1920), fonts: { load: async () => [] } } };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(PKG, 'scene.js'), 'utf8'), ctx);
    // `configure` es async pero sin imagenes que cargar resuelve en el mismo tick; se encadena.
    return ctx.configure({ width: 1080, height: 1920, fps: 30, scenes: [
      { id: 'R44', title: ['Dos fuerzas tiran', 'del mismo cambio.'], duration: 3,
        labels: ['IMPULSO', 'RESISTENCIA', 'RESULTADO'], accent: '#41debc', images: {}, fit: {}, ...(icons ? { icons } : {}) },
    ] }).then(() => { ctx.renderAt(2.3); return canvas.toBuffer('image/png'); });
  };

  return Promise.all([pintar(null), pintar({ objeto: 'clock' }), pintar({ objeto: 'no-existe-este-icono' })])
    .then(([sin, con, malo]) => {
      assert.notEqual(sin.toString('base64'), con.toString('base64'),
        'con icono el dibujo TIENE que cambiar; si no, la ranura no está donde se cree');
      assert.equal(sin.toString('base64'), malo.toString('base64'),
        'un nombre inventado debe dejar la escena EXACTAMENTE como estaba, no un agujero');
    });
});

// ── EL EMPAREJAMIENTO FUNCION -> RANURA ──────────────────────────────────────────────────────
//
// Es la pieza que evita una segunda llamada al modelo. El director contesta cuatro funciones de
// la frase sin saber que plantilla tocara, y aqui se reparten sobre las ranuras de la plantilla
// que Jev acabo eligiendo. Se prueba contra el INDICE REAL, no contra ranuras inventadas: si
// alguien cambia una `funcion` en el catalogo, este test lo nota.

const { emparejarIconos } = (() => {
  const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cipher-iconos-'));
  require('esbuild').buildSync({ entryPoints: [path.join(RAIZ, 'src/main/visuals/demo.ts')], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'd.cjs') });
  const m = require(path.join(temp, 'd.cjs'));
  process.on('exit', () => { try { fs.rmSync(temp, { recursive: true, force: true }); } catch {} });
  return m;
})();

const indice = JSON.parse(fs.readFileSync(
  path.join(RAIZ, 'plantillas', 'tanda-001', 'metadata', 'indice-plantillas.json'), 'utf8'));
const ranurasDe = id => indice.templates.find(t => t.id === id).iconSlots;

test('cada función del director cae en la ranura que la pide', () => {
  // R46 es estímulo y respuesta: lo que llega y lo que provoca.
  assert.deepEqual(emparejarIconos(ranurasDe('R46'), { sujeto: 'alarm-clock', contrario: 'footprints' }),
    { estimulo: 'alarm-clock', respuesta: 'footprints' });
  // R35 usa las tres a la vez.
  assert.deepEqual(emparejarIconos(ranurasDe('R35'),
    { sujeto: 'eye', meta: 'graduation-cap', contrario: 'message-circle' }),
    { foco: 'eye', meta: 'graduation-cap', interrupcion: 'message-circle' });
  // R48 es el único con alternativas, y son tres tarjetas DISTINTAS.
  assert.deepEqual(emparejarIconos(ranurasDe('R48'),
    { opcion1: 'microscope', opcion2: 'school', opcion3: 'building-2' }),
    { opcion1: 'microscope', opcion2: 'school', opcion3: 'building-2' });
});

test('el respaldo entra solo cuando falta la función principal', () => {
  // R36 solo tiene la meta. Si la frase no nombra ninguna, vale el sujeto antes que dejarla vacía.
  assert.deepEqual(emparejarIconos(ranurasDe('R36'), { sujeto: 'compass' }), { meta: 'compass' });
  assert.deepEqual(emparejarIconos(ranurasDe('R36'), { sujeto: 'compass', meta: 'flag' }), { meta: 'flag' });
});

test('lo que el director no dio deja la ranura vacía, no la rellena con otra cosa', () => {
  assert.deepEqual(emparejarIconos(ranurasDe('R46'), { sujeto: 'alarm-clock' }), { estimulo: 'alarm-clock' });
  assert.deepEqual(emparejarIconos(ranurasDe('R46'), {}), {});
  assert.deepEqual(emparejarIconos(ranurasDe('R46'), undefined), {});
  // Una plantilla con hueco de foto no tiene ranuras de icono: ahí habla la foto.
  assert.deepEqual(emparejarIconos(ranurasDe('R31'), { sujeto: 'eye' }), {});
});

// ── UNA PLANTILLA NO PUEDE QUEDARSE MUDA TENIENDO ICONOS DEL TEMA A MANO ─────────────────────
//
// VISTO EN PANTALLA (pasada real del 22-10-2026, escena 0): R48 pide `opcion1..3` y el director
// había dado `sujeto: plug` y `meta: bot` — dos iconos buenos, del tema —, así que las tres
// ranuras quedaron vacías y la plantilla pintó su ESTRELLA de siempre, que es el relleno
// decorativo prohibido: vale para cualquier guion y por eso no vale para ninguno.
test('si NINGUNA ranura encuentra su función, entra lo que hay antes que la estrella', () => {
  const r = emparejarIconos(ranurasDe('R48'), { sujeto: 'plug', meta: 'bot' });
  assert.deepEqual(r, { opcion1: 'plug', opcion2: 'bot' },
    'con las tres ranuras vacías, un icono del tema habla de la frase; la estrella no');
  // Lo que el director dio manda SIEMPRE que encaje: el respaldo no lo pisa.
  assert.deepEqual(emparejarIconos(ranurasDe('R48'), { opcion1: 'microscope', sujeto: 'plug' }),
    { opcion1: 'microscope' }, 'teniendo su función, la ranura no coge otra');
  // Y sin nada que repartir se queda como estaba.
  assert.deepEqual(emparejarIconos(ranurasDe('R48'), {}), {});
});

test('el respaldo NO reparte cuando la plantilla ya recibió su icono', () => {
  // R46 dibuja estímulo -> respuesta. Poner la `meta` en el hueco de la respuesta afirmaría que
  // la meta es la reacción al estímulo, y eso el director no lo dijo: peor que una ranura lisa.
  assert.deepEqual(emparejarIconos(ranurasDe('R46'), { sujeto: 'alarm-clock', meta: 'graduation-cap' }),
    { estimulo: 'alarm-clock' });
});

test('un icono no se repite dentro de la misma plantilla', () => {
  // Dos piezas iguales se leen como un error de montaje.
  const r = emparejarIconos(ranurasDe('R48'), { sujeto: 'plug', meta: 'plug', contrario: 'bot' });
  assert.deepEqual(Object.values(r), [...new Set(Object.values(r))]);
});

// ── EL bindingKey TIENE QUE LEERLO EL MOTOR ──────────────────────────────────────────────────
//
// MEDIDO (22-10-2026, escena 6): R26 declaraba `pieza1..pieza4` mientras su motor dibujaba
// leyendo `sujeto`, `contrario`, `meta` y `opcion1`. El emparejamiento rellenaba `pieza1`, el
// motor miraba `sujeto`, y el puzzle salía LISO en todos los vídeos — con dos iconos ya
// emparejados. Una ranura muerta no se nota: no falla nada, simplemente no se dibuja nunca.
test('cada bindingKey del índice la lee de verdad el motor de su paquete',
  { skip: raizActiva() ? false : 'sin biblioteca instalada' }, () => {
  const raiz = raizActiva();
  const idx = JSON.parse(fs.readFileSync(path.join(raiz, 'metadata', 'indice-plantillas.json'), 'utf8'));
  const lee = {};
  for (const paq of fs.readdirSync(path.join(raiz, 'packages'))) {
    const js = path.join(raiz, 'packages', paq, 'scene.js');
    if (!fs.existsSync(js)) continue;
    const src = fs.readFileSync(js, 'utf8');
    const claves = new Set([...src.matchAll(/\bicon?\('([a-zA-Z0-9_]+)'/g)].map(m => m[1]));
    // `icon('opcion' + (i + 1), …)`: las tres alternativas de R48 se nombran al vuelo.
    if (/icon\('opcion'\s*\+/.test(src)) for (const n of [1, 2, 3]) claves.add('opcion' + n);
    lee[paq] = claves;
  }
  const paqueteDe = id => {
    const n = Number(String(id).replace(/\D/g, ''));
    return Object.keys(lee).find(p => {
      const [a, b] = p.split('-').map(x => Number(x.replace(/\D/g, '')));
      return Number.isFinite(a) && Number.isFinite(b) && n >= a && n <= b;
    });
  };
  const muertas = [];
  for (const t of idx.templates)
    for (const r of t.iconSlots || []) {
      const paq = paqueteDe(t.id);
      if (paq && !lee[paq].has(r.bindingKey)) muertas.push(`${t.id}.${r.bindingKey} (motor ${paq})`);
    }
  assert.deepEqual(muertas, [], 'ranuras que el motor no dibuja jamás: ' + muertas.join(', '));
});

test('todas las funciones que declara el catálogo las produce el director', () => {
  // Si una ranura pidiera una función que `validate.ts` nunca escribe, se quedaría vacía en TODOS
  // los vídeos y nadie se enteraría: una ranura muerta no es un error visible.
  const DEL_DIRECTOR = new Set(['sujeto', 'contrario', 'meta', 'opcion1', 'opcion2', 'opcion3']);
  for (const t of indice.templates)
    for (const r of t.iconSlots || []) {
      assert.ok(DEL_DIRECTOR.has(r.funcion), `${t.id}.${r.bindingKey}: función "${r.funcion}" que el director nunca manda`);
      if (r.respaldo) assert.ok(DEL_DIRECTOR.has(r.respaldo), `${t.id}.${r.bindingKey}: respaldo "${r.respaldo}" imposible`);
    }
});

// ── EL SUELO: UN HUECO DE FOTO VACÍO LLEVA ICONO, NO UN AGUJERO ──────────────────────────────
//
// Cuando el director marca una escena como `foto` y la búsqueda no encuentra nada que concuerde
// con la frase, el hueco se rellenaba con un PNG transparente y quedaba una tarjeta vacía.
// MEDIDO en dos pasadas reales: 8 de 26 escenas marcadas `foto` acabaron así en una, y 7 de 22 en
// otra. Ni foto ni dibujo.
//
// El icono entra COMO IMAGEN, por el mismo camino que entraría la foto, así que vale para los tres
// motores sin tocar ninguno. Lo que se fija aquí es el orden en que se gastan y que un fallo
// nunca rompa el render.

const icono = (() => {
  const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cipher-icopng-'));
  require('esbuild').buildSync({ entryPoints: [path.join(RAIZ, 'src/main/visuals/icono-png.ts')], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'i.cjs') });
  const m = require(path.join(temp, 'i.cjs'));
  process.on('exit', () => { try { fs.rmSync(temp, { recursive: true, force: true }); } catch {} });
  return m;
})();

test('los iconos se gastan por orden de importancia, sin repetir', () => {
  const d = { sujeto: 'server', contrario: 'monitor-x', meta: 'landmark', opcion1: 'users' };
  assert.deepEqual(icono.iconosParaHuecos(1, d), ['server'], 'con un solo hueco manda el sujeto');
  assert.deepEqual(icono.iconosParaHuecos(3, d), ['server', 'monitor-x', 'landmark']);
  // Dos huecos con el MISMO dibujo se leen como un fallo de montaje.
  assert.deepEqual(icono.iconosParaHuecos(3, { sujeto: 'server', contrario: 'server', meta: 'landmark' }),
    ['server', 'landmark']);
  assert.deepEqual(icono.iconosParaHuecos(4, { sujeto: 'server' }), ['server'], 'no se inventa lo que no dio');
});

test('sin iconos del director no se devuelve nada: se vuelve al PNG transparente', () => {
  assert.deepEqual(icono.iconosParaHuecos(2, undefined), []);
  assert.deepEqual(icono.iconosParaHuecos(2, {}), []);
  assert.deepEqual(icono.iconosParaHuecos(0, { sujeto: 'server' }), []);
});

test('escribirIconoPng dice que NO en vez de romper, cuando no puede dibujar', async () => {
  const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cipher-suelo-'));
  try {
    // Una biblioteca que no existe: no hay catálogo ni canvas que valgan.
    assert.equal(await icono.escribirIconoPng({ templateRoot: path.join(temp, 'no-existe'),
      destino: path.join(temp, 'a.png'), nombre: 'server' }), false);
    assert.equal(fs.existsSync(path.join(temp, 'a.png')), false, 'no puede dejar un fichero a medias');
    // Un nombre vacío tampoco escribe nada.
    assert.equal(await icono.escribirIconoPng({ templateRoot: RAIZ, destino: path.join(temp, 'b.png'), nombre: '  ' }), false);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

/**
 * La raíz de la versión ACTIVA, que es la única que importa aquí.
 *
 * No vale «la primera versión que tenga canvas»: en disco conviven varias y las viejas no traen el
 * catálogo de iconos, así que esa búsqueda daba un falso negativo.
 */
function raizActiva() {
  const lib = path.join(process.env.APPDATA || '', 'cipher-studio', 'visuals-library');
  try {
    const p = JSON.parse(fs.readFileSync(path.join(lib, 'active-resources.json'), 'utf8'));
    const raiz = path.join(lib, String(p.templatePath || '').split('/').join(path.sep));
    return fs.existsSync(path.join(raiz, 'packages')) ? raiz : null;
  } catch { return null; }
}

test('en la biblioteca instalada sí dibuja, y un nombre inventado no', { skip: raizActiva() ? false : 'sin biblioteca instalada' }, async () => {
  const raizPlantillas = raizActiva();
  const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cipher-suelo2-'));
  try {
    const destino = path.join(temp, 'icono.png');
    const ok = await icono.escribirIconoPng({ templateRoot: raizPlantillas, destino, nombre: 'landmark' });
    assert.equal(ok, true, 'la biblioteca instalada debería traer el catálogo de iconos');
    const png = fs.readFileSync(destino);
    assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
    assert.ok(png.length > 2000, 'un PNG tan pequeño estaría en blanco');
    // Se reutiliza: el mismo icono sale en varias escenas del mismo vídeo.
    const antes = fs.statSync(destino).mtimeMs;
    await icono.escribirIconoPng({ templateRoot: raizPlantillas, destino, nombre: 'landmark' });
    assert.equal(fs.statSync(destino).mtimeMs, antes, 'no debería reescribirlo');
    // Un nombre que no existe NO deja un fichero: quien llama vuelve al PNG transparente.
    const malo = path.join(temp, 'malo.png');
    assert.equal(await icono.escribirIconoPng({ templateRoot: raizPlantillas, destino: malo, nombre: 'no-existe-esto' }), false);
    assert.equal(fs.existsSync(malo), false);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});
