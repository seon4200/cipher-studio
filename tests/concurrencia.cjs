'use strict';
// BUSCAR IMAGENES DE VARIAS ESCENAS A LA VEZ.
//
// MEDIDO en una pasada real de 37 escenas: 13,0 min en total y 7,3 -- el 56% -- fueron 35
// busquedas hechas UNA DETRAS DE OTRA, a 12 s cada una. Aqui se fija lo que puede romperse al
// solaparlas: que no se pase del tope, que el orden de salida sea el de entrada, que un fallo
// fatal no siga lanzando llamadas condenadas, y sobre todo que dos escenas no se queden con la
// MISMA imagen por reservarla tarde.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, con, res;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-conc-'));
  const b = (entrada, salida) => require('esbuild').buildSync({ entryPoints: [path.join(__dirname, entrada)], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, salida) });
  b('../src/main/visuals/concurrencia.ts', 'c.cjs');
  b('../src/main/visuals/resolver-imagenes.ts', 'r.cjs');
  b('../src/main/visuals/imagenes-escena.ts', 'e.cjs');
  con = require(path.join(temp, 'c.cjs'));
  res = require(path.join(temp, 'r.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const dormir = ms => new Promise(r => setTimeout(r, ms));

test('nunca hay más en vuelo que el tope, y van de verdad a la vez', async () => {
  let enVuelo = 0, maximo = 0;
  const t = Date.now();
  const { resultados } = await con.conConcurrencia(Array.from({ length: 12 }, (_, i) => i), async n => {
    maximo = Math.max(maximo, ++enVuelo);
    await dormir(60);
    enVuelo--;
    return n * 2;
  }, { tope: 4 });
  assert.equal(maximo, 4);
  assert.deepEqual(resultados, Array.from({ length: 12 }, (_, i) => i * 2));   // y en ORDEN
  // 12 tareas de 60 ms en serie serían 720 ms; de 4 en 4, unas 180.
  assert.ok(Date.now() - t < 450, 'debería tardar como 3 tandas, no como 12');
});

test('el orden de salida es el de entrada aunque terminen desordenadas', async () => {
  const { resultados } = await con.conConcurrencia([300, 10, 200, 20], async ms => { await dormir(ms / 10); return ms; }, { tope: 4 });
  assert.deepEqual(resultados, [300, 10, 200, 20]);
});

test('un fallo normal no tumba a los demás: se guarda y se sigue', async () => {
  const { resultados, errores } = await con.conConcurrencia([1, 2, 3], async n => {
    if (n === 2) throw new Error('esta falló');
    return n;
  }, { tope: 2 });
  assert.deepEqual(resultados, [1, undefined, 3]);
  assert.match(String(errores[1].message), /esta falló/);
});

// "Esto no va a funcionar si se repite" (crédito agotado, modelo sin visión): seguir lanzando
// treinta llamadas condenadas solo gasta cuota y tiempo.
test('un fallo FATAL deja de lanzar las que faltan y se propaga', async () => {
  let lanzadas = 0;
  await assert.rejects(con.conConcurrencia(Array.from({ length: 20 }, (_, i) => i), async n => {
    lanzadas++;
    await dormir(10);
    if (n === 1) throw Object.assign(new Error('sin crédito'), { fatalVerificacion: true });
    return n;
  }, { tope: 2 }), /sin crédito/);
  assert.ok(lanzadas < 20, 'no debe lanzarlas todas: lanzó ' + lanzadas);
});

test('el tope se puede ajustar por entorno y queda acotado', () => {
  const previo = process.env.CIPHER_CONCURRENCIA;
  try {
    process.env.CIPHER_CONCURRENCIA = '8';
    assert.equal(con.topeConfigurado(), 8);
    assert.equal(con.topeConfigurado({ tope: 2 }), 2);                 // lo explícito manda
    process.env.CIPHER_CONCURRENCIA = '999';
    assert.equal(con.topeConfigurado(), 16);                           // acotado por arriba
    process.env.CIPHER_CONCURRENCIA = '0';
    assert.equal(con.topeConfigurado(), con.TOPE_POR_DEFECTO);         // 0 no es un tope válido
  } finally { if (previo === undefined) delete process.env.CIPHER_CONCURRENCIA; else process.env.CIPHER_CONCURRENCIA = previo; }
});

// ── BUSCAR EXACTAMENTE LO QUE PIDE LA PLANTILLA ─────────────────────────────────────────────────
//
// MEDIDO: pedir DOS imagenes por escena a ciegas bajo 56 para colocar 23 -- 33 tiradas -- y eso se
// comio entera la ganancia de buscar en paralelo (7,2 min contra 7,3 en serie). Las plantillas de
// esa misma pasada pedian 27 huecos: 19 escenas con 0, 11 con 1, 5 con 2 y 2 con 3.
test('se piden tantas imágenes como huecos tiene la plantilla, ni una más', async () => {
  const esc = require(path.join(temp, 'e.cjs'));
  for (const cuantas of [0, 1, 2, 3]) {
    let llamadas = 0;
    const d = { ...deps(new Set()), buscar: async () => { llamadas++; return [cand('wikimedia', 'a' + llamadas, 'algo')]; } };
    const r = await esc.resolverImagenesDeEscena({
      escena: { id: 'E1', frase: 'una frase', contextoAntes: [], contextoDespues: [], intencion: 'x',
        relacion: 'literal', elementos: ['uno', 'dos', 'tres'], searchQueries: ['q1'] },
      cuantas, deps: d, vertical: true });
    assert.equal(r.length, cuantas, 'con ' + cuantas + ' huecos');
    assert.equal(llamadas, cuantas, 'una búsqueda por hueco, con ' + cuantas);
  }
});

test('dentro de una escena se busca EN SERIE: la segunda ve lo que se llevó la primera', async () => {
  const esc = require(path.join(temp, 'e.cjs'));
  const yaUsadas = new Set();
  const d = deps(yaUsadas);
  const r = await esc.resolverImagenesDeEscena({
    escena: { id: 'E1', frase: 'una frase', contextoAntes: [], contextoDespues: [], intencion: 'x',
      relacion: 'literal', elementos: ['uno', 'dos'], searchQueries: ['q1'] },
    cuantas: 2, deps: d, vertical: true });
  assert.equal(r.length, 2);
  assert.notEqual(r[0].elegida.id, r[1].elegida.id, 'las dos imágenes de una escena no pueden ser la misma');
});

// ── LA RESERVA, QUE ES EL FALLO SUTIL DEL PARALELO ──────────────────────────────────────────────
//
// `yaUsadas` se apuntaba DESPUES de bajar la imagen. En serie daba igual; con dos escenas buscando
// a la vez, las dos eligen la misma mientras ninguna ha terminado, y el vídeo sale con la foto
// repetida -- justo lo que ese conjunto existe para impedir.
const cand = (fuente, id, titulo) => ({ fuente, id, titulo, descripcion: '', etiquetas: '',
  miniatura: `https://m/${id}`, url: `https://u/${id}`, width: 1600, height: 1200, posicion: 0, licenciaConocida: true });
const deps = (yaUsadas, alDescargar) => ({
  yaUsadas,
  buscar: async () => [cand('wikimedia', 'la-buena', 'la buena'), cand('wikimedia', 'la-otra', 'la otra')],
  bajarMiniatura: async () => 'data:image/jpeg;base64,QUJD',
  verificar: async input => ({ veredictos: input.candidatas.map(c => ({ id: c.id, encaja: 9, ve: 've ' + c.titulo })),
    elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1 }),
  descargar: async c => { if (alDescargar) await alDescargar(c); return { file: '/f/' + c.id, sha: 's' + c.id, width: 1600, height: 1200, transparente: false }; },
});
const peticion = () => ({ necesidad: { escenaId: 'E1', frase: 'una frase', contextoAntes: [], contextoDespues: [], intencion: 'algo', relacion: 'literal' },
  consultas: ['q1'], vertical: true });

test('dos escenas a la vez NO se quedan con la misma imagen', async () => {
  const yaUsadas = new Set();
  // La descarga tarda: sin reserva previa, las dos eligen "la-buena" antes de que ninguna acabe.
  const d = deps(yaUsadas, () => dormir(40));
  const [a, b] = await Promise.all([res.resolverImagen(peticion(), d), res.resolverImagen(peticion(), d)]);
  assert.ok(a.elegida && b.elegida);
  assert.notEqual(a.elegida.id, b.elegida.id, 'cada escena debe llevarse una imagen distinta');
});

test('si la descarga falla, la imagen se LIBERA para que otra escena pueda usarla', async () => {
  const yaUsadas = new Set();
  let primera = true;
  const d = deps(yaUsadas, c => {
    if (c.id === 'la-buena' && primera) { primera = false; throw new Error('no se pudo bajar'); }
    return Promise.resolve();
  });
  const uno = await res.resolverImagen(peticion(), d);
  assert.equal(uno.elegida.id, 'la-otra');                             // la primera cayó a la siguiente
  assert.ok(!yaUsadas.has('wikimedia:la-buena'), 'la fallida no puede quedar reservada');
  const dos = await res.resolverImagen(peticion(), d);
  assert.equal(dos.elegida.id, 'la-buena');                            // y otra escena sí puede usarla
});

test('una imagen demasiado pequeña tampoco queda reservada', async () => {
  const yaUsadas = new Set();
  const d = { ...deps(yaUsadas), descargar: async c => ({ file: '/f', sha: 's', width: 100, height: 80, transparente: false }) };
  const r = await res.resolverImagen(peticion(), d);
  assert.equal(r.elegida, null);
  assert.equal(yaUsadas.size, 0);
});
