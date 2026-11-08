/**
 * ESTILOS NARRATIVOS · el plan legal por ESCENAS (receta «legal-actos»).
 *
 *   node --test tests/plan-legal.cjs
 *   npm run test:plan-legal
 *
 * QUÉ CLAVA. Los frenos que salieron de las pruebas del 07-11-2026 (el ensayo con actos y los 4 vídeos con escenas):
 *   - las posiciones salen de frases literales; una escena cuya frase no está, o que es de después del final de la
 *     historia principal, se quita; la sorpresa necesita su frase y no habla de otros países;
 *   - el fiscal tumba solo si lo dice Y da razón (sin autoría, un trozo que lo desmiente, algo que falta), y si
 *     faltan escenas, las tumbadas solo porque «falta» algo se miran otra vez;
 *   - delitos distintos, las mejores que aguantan, en el orden de la historia;
 *   - una pena solo vale con sus cifras en la cita (en número o en letra, «1,000» es una cifra), nunca de otro país
 *     ni leyendo una suma como pena entera; y una investigación que no termina se corta en su tope;
 *   - dos ángulos sin «tú», y el giro del final con su frase;
 *   - la puerta de la reescritura: sin la receta no entra nada; con ella, un plan válido o no se escribe;
 *   - el guion: «tú» (también «tuyo»), «acto/escena», preguntas que no son el gancho, delitos y penas fuera del plan
 *     (palabra entera: «clavado» no es «lavado»; «soborno» es el cohecho del plan).
 *
 * NO TOCA LA RED. La IA y la investigación son falsas, con respuestas grabadas sobre una historia inventada.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RAIZ = process.env.CIPHER_RAIZ || path.resolve(__dirname, '..');
const tmps = [];
function compila(entrada) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-legal-'));
  tmps.push(tmp);
  const salida = path.join(tmp, 'm.cjs');
  require(path.join(RAIZ, 'node_modules', 'esbuild')).buildSync({ entryPoints: [path.join(RAIZ, entrada)],
    bundle: true, platform: 'node', format: 'cjs', outfile: salida, external: ['electron'], logLevel: 'error' });
  return require(salida);
}
process.on('exit', () => { for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} } });

const P = compila('src/main/plan-legal.ts');

// ── La historia inventada: un segmento de Whisper cada 10 s, dos por bloque de 20 s ─────────────
const FRASES = [
  'todo comienza en un pueblo pequeño donde Bruno Salas trabaja como cajero en el banco central', // b0
  'cada mañana su vecino Ramiro se burla de él delante de todos los clientes [música]',
  'Bruno aguanta en silencio pero una noche decide vengarse de su vecino', // b1
  'con un martillo rompe todos los cristales del coche de Ramiro y huye corriendo',
  'al día siguiente Ramiro denuncia los daños pero nadie vio quién fue', // b2
  'en el banco Bruno descubre que el gerente guarda la llave de la bóveda en un cajón',
  'durante semanas observa los turnos del guardia y anota cada movimiento en una libreta', // b3
  'una noche de lluvia entra por la puerta trasera con la llave del gerente',
  'abre la bóveda y se lleva tres bolsas llenas de billetes sin que suene la alarma', // b4
  'esconde el dinero debajo del suelo de su cocina y vuelve a trabajar como si nada',
  'de pronto se compra un coche deportivo y un reloj de oro que no puede pagar con su sueldo', // b5
  'el guardia Tomás empieza a sospechar y lo sigue hasta su casa',
  'Bruno lo descubre y lo engaña para que baje al sótano del edificio', // b6
  'allí encierra al guardia en el sótano y escapa con el resto del dinero',
  'Tomás pasa dos días encerrado hasta que unos vecinos oyen sus golpes', // b7
  'mientras tanto alguien entra en el apartamento de Bruno y lo deja todo revuelto [ __ ]',
  'su cuarto fue saqueado y faltan las bolsas que quedaban debajo de la cocina', // b8
  'Bruno vuelve al banco para devolver la llave pero el gerente lo está esperando',
  'el gerente le pide la mitad del dinero a cambio de no decir nada', // b9
  'y así termina la primera historia de Bruno el cajero', // · fin de la historia principal
  'en la segunda película su hermano Leo llega al pueblo buscando venganza', // b10
  'Leo roba una moto y destroza la feria del pueblo con ella',
  'la segunda historia acaba con Leo detenido por la policía en la frontera' // b11
];
const SEGMENTOS = FRASES.map((text, i) => ({ start: i * 10, end: i * 10 + 9.5, text }));
const fuente = () => P.fuenteDeSegmentos(SEGMENTOS);
const BRUNO = 'Bruno Salas';
const copia = x => JSON.parse(JSON.stringify(x));

const ESCENAS = {
  protagonista: BRUNO,
  finHistoria: 'y así termina la primera historia de Bruno el cajero',
  escenas: [
    { escena: 'Bruno vacía la bóveda con la llave del gerente.', cita: 'abre la bóveda y se lleva tres bolsas llenas de billetes', delito: 'robo', acusado: BRUNO,
      elementos: [{ elemento: 'apoderarse de algo ajeno', cita: 'se lleva tres bolsas llenas de billetes' }, { elemento: 'sin permiso del dueño', cita: 'entra por la puerta trasera con la llave del gerente' }], consulta: 'pena por robo' },
    { escena: 'Bruno encierra al guardia en el sótano.', cita: 'allí encierra al guardia en el sótano y escapa con el resto del dinero', delito: 'privación ilegal de la libertad', acusado: BRUNO,
      elementos: [{ elemento: 'encerrar a alguien', cita: 'encierra al guardia en el sótano' }], consulta: 'pena por privación ilegal de la libertad' },
    { escena: 'Bruno rompe el coche de Ramiro.', cita: 'con un martillo rompe todos los cristales del coche de Ramiro', delito: 'daño en propiedad ajena', acusado: BRUNO,
      elementos: [{ elemento: 'dañar algo ajeno', cita: 'rompe todos los cristales del coche de Ramiro' }], consulta: 'pena por daño en propiedad ajena' },
    { escena: 'Alguien saquea el cuarto de Bruno.', cita: 'su cuarto fue saqueado y faltan las bolsas', delito: 'Robo', acusado: 'alguien',
      elementos: [{ elemento: 'apoderarse', cita: 'faltan las bolsas que quedaban debajo de la cocina' }], consulta: 'pena por robo' },
    { escena: 'Bruno incendia el banco.', cita: 'Bruno incendia el banco con gasolina antes de huir', delito: 'incendio', acusado: BRUNO, elementos: [], consulta: 'x' },
    { escena: 'Leo roba una moto.', cita: 'Leo roba una moto y destroza la feria del pueblo con ella', delito: 'robo de vehículo', acusado: 'Leo', elementos: [], consulta: 'x' }
  ],
  sorpresa: 'Comprarse un deportivo caro no es delito por sí solo.', citaSorpresa: 'se compra un coche deportivo y un reloj de oro'
};
const v = (veredicto, extra = {}) => ({ autoria: 'sí', trozosAutoria: [3], falta: [], desmiente: [], veredicto, motivo: 'm', ...extra });
const FISCAL = {
  'robo|Bruno Salas': v('se sostiene'),
  'privación ilegal de la libertad|Bruno Salas': v('se cae'), // dice «se cae» sin ninguna razón: no se tumba
  'daño en propiedad ajena|Bruno Salas': v('se cae', { autoria: 'no se sabe', trozosAutoria: [] }),
  'Robo|alguien': v('se sostiene')
};
const CITA = {
  robo: { dato: 'El robo se castiga con dos a cuatro años según el valor.', cita: 'Al que se apodere de una cosa ajena mueble sin consentimiento de quien puede disponer de ella se le impondrá de dos a cuatro años de prisión cuando el valor de lo robado exceda de cien veces el salario.', dominio: 'diputados.gob.mx' },
  priv: { dato: 'La privación ilegal de la libertad se castiga con seis meses a tres años.', cita: 'Al particular que prive a otro de su libertad se le impondrá de seis meses a tres años de prisión.', dominio: 'mexico.justia.com' }
};
const dosier = (citas, tema = 't') => ({ version: 1, tema, pais: 'México', creado: '2026-11-07T00:00:00.000Z', busquedas: [],
  fuentes: citas.map((c, i) => ({ n: i + 1, url: `https://${c.dominio}/${i}`, dominio: c.dominio, titulo: 't', deFragmentos: false })),
  datos: citas.map((c, i) => ({ dato: c.dato, apoyos: [{ fuente: i + 1, cita: c.cita }], unaFuente: true })),
  descartados: 0, avisos: [], coste: { busquedas: 0, paginas: citas.length, proveedor: 'falso' } });
function falsaInvestigacion(alLlamar) {
  const temas = [];
  const fn = async ({ tema }) => {
    temas.push(tema);
    if (alLlamar) alLlamar(temas.length);
    return { success: true, dosier: dosier(/privaci/.test(tema) ? [CITA.priv] : /robo/.test(tema) ? [CITA.robo] : [], tema) };
  };
  fn.temas = temas;
  return fn;
}
const PENAS = { delitos: [
  { n: 1, vale: 1, pena: 'de dos a cuatro años de prisión', condicion: 'cuando el valor de lo robado exceda de cien veces el salario', condicionTipo: 'grado' },
  { n: 2, vale: 2, pena: 'de seis meses a tres años de prisión', condicion: null }] };
const GANCHO = {
  angulos: [
    { gancho: '¿Qué pasaría legalmente si un cajero vaciara la bóveda de su propio banco?', supongamos: 'Supongamos que el gerente lo denuncia.' },
    { gancho: '¿Qué pasaría legalmente si tú encerraras a un guardia?', supongamos: 'x' },
    { gancho: '¿Qué pasaría legalmente si alguien encerrara a un guardia en un sótano?', supongamos: 'Supongamos que el guardia lo denuncia.' }],
  giro: 'El gerente le pide la mitad del dinero a cambio de callar.', citaGiro: 'el gerente le pide la mitad del dinero a cambio de no decir nada'
};

function falsaIA(cambios = {}) {
  const llamadas = [];
  const R = { escenas: ESCENAS, fiscal: FISCAL, penas: PENAS, gancho: GANCHO, ...cambios };
  const fn = async (sistema, prompt, max) => {
    llamadas.push({ sistema, prompt, max });
    let r;
    if (prompt.includes('EL GUION, EN FRASES NUMERADAS')) r = R.verificador || { frases: [] };
    else if (prompt.includes('UN FISCAL LA TUMBÓ PORQUE FALTA')) r = R.segunda;
    else if (prompt.includes('FALLOS QUE ENCONTRÓ CIPHER')) r = R.arreglos || { arreglos: [] };
    else if (sistema.includes('FISCAL CONTRARIO')) {
      const m = prompt.match(/LA ACUSACIÓN \(de un guion hipotético\): (.+?), contra ([^.]+)\./);
      r = typeof R.fiscal === 'function' ? R.fiscal(m[1], m[2]) : R.fiscal[`${m[1]}|${m[2]}`];
    } else if (sistema.includes('revisor de penas')) r = R.penas;
    else if (prompt.includes('ESCENAS DEL GUION:')) r = R.gancho;
    else if (prompt.includes('ESCENAS de la historia principal')) r = R.escenas;
    if (r instanceof Error) throw r;
    if (r === undefined) throw new Error('la IA falsa no sabe responder a esto: ' + prompt.slice(0, 120));
    return { texto: typeof r === 'string' ? r : '```json\n' + JSON.stringify(r) + '\n```', proveedor: 'deepseek' };
  };
  fn.llamadas = llamadas;
  return fn;
}
const preparado = async (ia = falsaIA(), inv = falsaInvestigacion(), minutos = 1, extra = {}) => {
  const r = await P.prepararEscenas({ fuente: fuente(), minutos, pedirIA: ia, investigar: inv, esperaReintentoMs: 1, ahora: () => new Date('2026-11-07T12:00:00Z'), ...extra });
  assert.ok(r.success, r.error);
  return r.estado;
};

// ── 1 · El texto de origen ─────────────────────────────────────────────────────────────────
test('fuente: Whisper va en bloques de 20 s con su segundo, sin [música] ni la censura «[ __ ]»; un guion pegado, en bloques de 50 palabras', () => {
  const f = fuente();
  assert.strictEqual(f.bloques.length, 12);
  assert.deepStrictEqual([f.bloques[0].seg, f.bloques[1].seg, f.bloques[11].seg], [0, 20, 220]);
  assert.ok(f.tieneTiempos);
  assert.ok(!/música|__/.test(f.bloques.map(b => b.texto).join(' ')));
  const t = P.fuenteDeTexto(FRASES.join(' '));
  assert.ok(!t.tieneTiempos);
  assert.strictEqual(t.bloques[0].seg, null);
  assert.strictEqual(t.bloques[0].texto.split(' ').length, 50);
});

test('fuente: un texto demasiado corto no da para escenas, y solo se hacen 1 o 3 minutos', async () => {
  const ia = falsaIA();
  const corto = await P.prepararEscenas({ fuente: P.fuenteDeTexto('Bruno rompe un coche y huye.'), minutos: 1, pedirIA: ia, investigar: falsaInvestigacion() });
  assert.ok(!corto.success && /corto/.test(corto.error));
  const cinco = await P.prepararEscenas({ fuente: fuente(), minutos: 5, pedirIA: ia, investigar: falsaInvestigacion() });
  assert.ok(!cinco.success && /1 o 3 minutos/.test(cinco.error));
  assert.strictEqual(ia.llamadas.length, 0);
});

test('frase literal: se encuentra su bloque; una frase reescrita no; y se busca desde donde se pide', () => {
  const f = fuente();
  assert.strictEqual(P.buscarFrase('abre la bóveda y se lleva tres bolsas llenas de billetes', f), 4);
  assert.strictEqual(P.buscarFrase('Bruno saca el dinero de la caja fuerte del banco', f), null);
  assert.strictEqual(P.buscarFrase('una noche de lluvia entra por la puerta trasera', f, 4), null);
  assert.strictEqual(P.buscarFrase('huye corriendo al día siguiente Ramiro denuncia los daños', f), 1);
});

// ── 2 · Las escenas ────────────────────────────────────────────────────────────────────────
test('escenas: se quitan las de frase inventada y las de después del final; la sorpresa necesita su frase y no habla de países', () => {
  const f = fuente();
  const r = P.leerEscenas(ESCENAS, f);
  assert.strictEqual(r.finBloque, 9);
  assert.deepStrictEqual(r.candidatas.map(c => c.delito), ['robo', 'privación ilegal de la libertad', 'daño en propiedad ajena', 'Robo']);
  assert.ok(r.avisos.some(a => /«incendio» fuera: su frase no está/.test(a)));
  assert.ok(r.avisos.some(a => /«robo de vehículo» fuera: es de después del final/.test(a)));
  assert.match(r.sorpresa, /deportivo/);
  assert.strictEqual(r.candidatas[0].elementos[1].comprobada, true);
  const malas = P.leerEscenas({ ...ESCENAS, sorpresa: 'En México comprarse un coche no es delito.' }, f);
  assert.strictEqual(malas.sorpresa, '');
  const sinCita = P.leerEscenas({ ...ESCENAS, citaSorpresa: 'una frase que no existe en ningún sitio del texto' }, f);
  assert.strictEqual(sinCita.sorpresa, '');
  const sinFin = P.leerEscenas({ ...ESCENAS, finHistoria: 'y colorín colorado este cuento se ha acabado' }, f);
  assert.strictEqual(sinFin.finBloque, 11);
});

test('fiscal: se cae solo si lo dice Y da razón (sin autoría, un trozo que lo desmiente, algo que falta)', () => {
  const F = P.trozosDe(fuente(), [0, 1, 2, 3]);
  assert.strictEqual(P.juzgarFiscal(v('se sostiene'), F).cae, false);
  assert.strictEqual(P.juzgarFiscal(v('se cae'), F).cae, false);
  assert.strictEqual(P.juzgarFiscal(null, F).cae, false);
  assert.deepStrictEqual([P.juzgarFiscal(v('se cae', { autoria: 'no' }), F).cae, P.juzgarFiscal(v('se cae', { autoria: 'no' }), F).por], [true, 'sin autoría']);
  assert.match(P.juzgarFiscal(v('se cae', { desmiente: [2] }), F).por, /lo desmiente: «/);
  assert.strictEqual(P.juzgarFiscal(v('se cae', { desmiente: [999] }), F).cae, false);
  assert.match(P.juzgarFiscal(v('se cae', { falta: ['el dinero viene de un delito'] }), F).por, /falta: el dinero viene de un delito/);
  const j = P.juzgarFiscal(v('se cae', { falta: ['x'] }), F);
  assert.deepStrictEqual([j.tipo, j.falta], ['falta', ['x']]);
  const k = P.juzgarFiscal(v('se cae', { autoria: 'no', falta: ['x'] }), F);
  assert.deepStrictEqual([k.tipo, k.falta], ['autoria', []]);
});

test('segunda mirada: si faltan escenas, una tumbada solo porque «falta» algo se mira otra vez, y vuelve solo con razón', async () => {
  const fiscal = { ...FISCAL, 'privación ilegal de la libertad|Bruno Salas': v('se cae', { falta: ['que fuera contra su voluntad'] }) };
  const segundas = ia => ia.llamadas.filter(l => l.prompt.includes('UN FISCAL LA TUMBÓ PORQUE FALTA'));
  // Vuelve: un trozo lo muestra.
  const ia = falsaIA({ fiscal, segunda: { faltas: [{ falta: 'que fuera contra su voluntad', exige: 'sí', muestra: 'sí', trozos: [1] }], veredicto: 'se sostiene', motivo: 'lo encierra' } });
  const e = await preparado(ia);
  assert.deepStrictEqual(e.escenas.map(x => x.delito), ['robo', 'privación ilegal de la libertad']);
  assert.ok(e.avisos.some(a => /«privación ilegal de la libertad» vuelve: el fiscal decía que faltaba que fuera contra su voluntad/.test(a)));
  assert.ok(!e.caidas.some(c => /privación/.test(c)));
  // Solo la de «falta»: la de sin autoría (daño en propiedad ajena) no se mira otra vez.
  assert.strictEqual(segundas(ia).length, 1);
  assert.match(segundas(ia)[0].prompt, /privación ilegal de la libertad, contra Bruno Salas/);
  // No vuelve: dice «se sostiene» sin trozo, y la ley sí lo pide.
  const sinTrozo = falsaIA({ fiscal, segunda: { faltas: [{ falta: 'x', exige: 'sí', muestra: 'sí', trozos: [] }], veredicto: 'se sostiene' } });
  const e2 = await preparado(sinTrozo);
  assert.deepStrictEqual(e2.escenas.map(x => x.delito), ['robo']);
  assert.ok(e2.caidas.some(c => /«privación ilegal de la libertad».*falta: que fuera contra su voluntad/.test(c)));
  // Vuelve: la ley no pide eso para ese delito.
  const noExige = falsaIA({ fiscal, segunda: { faltas: [{ falta: 'x', exige: 'no', muestra: 'no' }], veredicto: 'se sostiene' } });
  assert.strictEqual((await preparado(noExige)).escenas.length, 2);
  // Una segunda mirada que no responde no cambia nada.
  const calla = falsaIA({ fiscal, segunda: new Error('503') });
  assert.deepStrictEqual((await preparado(calla)).escenas.map(x => x.delito), ['robo']);
  // Con escenas de sobra no hay segunda mirada.
  const normal = falsaIA();
  await preparado(normal);
  assert.strictEqual(segundas(normal).length, 0);
});

// ── 3 · Las penas ──────────────────────────────────────────────────────────────────────────
test('pena: sus cifras tienen que estar en la cita; nada de otro país (.es, .gov, dólares); una suma no es la pena entera', () => {
  const f = fuente();
  const datos = [{ n: 1, dato: '', cita: 'Al que cause daño en propiedad ajena se le impondrá prisión de seis meses a cinco años y multa.', dominio: 'diputados.gob.mx' },
    { n: 2, dato: '', cita: 'Al que cause daño se le impondrá prisión de seis meses a cinco años.', dominio: 'conceptosjuridicos.es' },
    { n: 3, dato: '', cita: 'Si el robo se ejecuta con violencia, a la pena se agregarán de seis meses a cinco años de prisión.', dominio: 'diputados.gob.mx' },
    { n: 4, dato: '', cita: 'Securities fraud is punishable by up to 25 years and fines of 250,000 dollars.', dominio: 'justice.gov' },
    { n: 5, dato: '', cita: 'La multa puede llegar a 500 000 dólares y veinticinco años.', dominio: 'abogados.com' }];
  assert.ok(P.comprobarPena({ vale: 1, pena: 'prisión de seis meses a cinco años', cumple: 'sí' }, datos, f).verificada);
  assert.match(P.comprobarPena({ vale: 1, pena: 'de diez a veinte años', cumple: 'sí' }, datos, f).rechazo, /cifras que la cita no dice: diez, veinte/);
  assert.match(P.comprobarPena({ vale: 2, pena: 'prisión de seis meses a cinco años' }, datos, f).rechazo, /otro país/);
  assert.match(P.comprobarPena({ vale: 4, pena: 'hasta 25 years' }, datos, f).rechazo, /otro país/);
  assert.match(P.comprobarPena({ vale: 5, pena: 'veinticinco años' }, datos, f).rechazo, /otro país/);
  assert.match(P.comprobarPena({ vale: 3, pena: 'de seis meses a cinco años de prisión' }, datos, f).rechazo, /SUMA/);
  assert.ok(P.comprobarPena({ vale: 3, pena: 'a la pena del robo se suman de seis meses a cinco años' }, datos, f).verificada);
  const g = P.comprobarPena({ vale: 1, pena: 'prisión de seis meses a cinco años', condicion: 'daño en propiedad ajena' }, datos, f);
  assert.strictEqual(g.condicionTipo, 'grado');
});

test('pena: «1,000» es una sola cifra, y «cinco» vale por «5» (en los dos sentidos)', () => {
  const f = fuente();
  const datos = [{ n: 1, dato: '', cita: 'se impondrán de cinco a quince años de prisión y hasta mil días multa', dominio: 'diputados.gob.mx' },
    { n: 2, dato: '', cita: 'prisión de 5 a 10 años y de 1.000 a 10 000 días multa', dominio: 'mexico.justia.com' }];
  // Lo que se tiraba con *¿Qué pasó ayer?*: la cita en letra y la pena en número, con «1,000».
  assert.ok(P.comprobarPena({ vale: 1, pena: '5 a 15 años de prisión y hasta 1,000 días multa' }, datos, f).verificada);
  assert.ok(P.comprobarPena({ vale: 2, pena: 'de cinco a diez años de prisión y de mil a diez mil días multa' }, datos, f).verificada);
  assert.match(P.comprobarPena({ vale: 1, pena: '5 a 20 años de prisión' }, datos, f).rechazo, /cifras que la cita no dice: 20$/);
  assert.deepStrictEqual([P.enLetra(15), P.enLetra(45), P.enLetra(100), P.enLetra(1500), P.enLetra(5000)], ['quince', 'cuarenta y cinco', 'cien', 'mil quinientos', 'cinco mil']);
  assert.deepStrictEqual(P.cifras('de 1,000 a 5 000 días'), ['1000', '5000']);
});

// ── 4 · El plan entero ─────────────────────────────────────────────────────────────────────
test('preparar: 2 escenas en 1 minuto, las que aguantan, sin repetir delito y en el orden de la historia, con su pena', async () => {
  const ia = falsaIA(), inv = falsaInvestigacion();
  const e = await preparado(ia, inv);
  assert.deepStrictEqual(e.escenas.map(x => `${x.delito} [${x.bloque}]`), ['robo [4]', 'privación ilegal de la libertad [6]']);
  assert.ok(e.caidas.some(c => /«daño en propiedad ajena».*sin autoría/.test(c)));
  // Una investigación por delito elegido, nada más.
  assert.strictEqual(inv.temas.length, 2);
  assert.match(inv.temas[0], /delito de robo/);
  assert.deepStrictEqual(e.escenas.map(x => [x.pena, x.verificada]), [['de dos a cuatro años de prisión', true], ['de seis meses a tres años de prisión', true]]);
  assert.strictEqual(e.escenas[0].condicionTipo, 'grado');
  // Los ángulos: el de «tú» fuera; el giro, con su frase del final.
  assert.deepStrictEqual(e.angulos.map(a => a.gancho), [GANCHO.angulos[0].gancho, GANCHO.angulos[2].gancho]);
  assert.match(e.giro, /mitad del dinero/);
  assert.match(e.sorpresa, /deportivo/);
  assert.strictEqual(e.version, 2);
  // Escenas (1) + 4 fiscales + penas (1) + gancho (1).
  assert.strictEqual(ia.llamadas.length, 7);
  assert.strictEqual(e.coste.llamadas, 7);
});

test('preparar: con 3 minutos caben 3, pero solo quedan las que aguantan', async () => {
  const e = await preparado(falsaIA(), falsaInvestigacion(), 3);
  assert.strictEqual(e.escenas.length, 2);
  assert.strictEqual(e.minutos, 3);
});

test('preparar: una pena de otro país no se usa (se dice «cárcel y multa» y se avisa); un fiscal que no responde no tumba nada', async () => {
  const penas = { delitos: [{ n: 1, vale: 1, pena: 'de dos a cuatro años de prisión y 500 dólares' }, PENAS.delitos[1]] };
  const fiscal = (d, a) => d === 'robo' ? new Error('Gemini 429') : FISCAL[`${d}|${a}`];
  const e = await preparado(falsaIA({ penas, fiscal }));
  assert.strictEqual(e.escenas[0].delito, 'robo');
  assert.deepStrictEqual([e.escenas[0].pena, e.escenas[0].verificada], ['cárcel y multa', false]);
  assert.ok(e.avisos.some(a => /La pena de «robo» no se usa \(la pena es de otro país\)/.test(a)));
  assert.ok(e.avisos.some(a => /El fiscal no respondió sobre «robo»/.test(a)));
});

test('preparar: sin escenas, o si el fiscal las tumba todas, no hay plan (y lo dice); un giro sin su frase no se usa', async () => {
  const sin = await P.prepararEscenas({ fuente: fuente(), minutos: 1, pedirIA: falsaIA({ escenas: { ...ESCENAS, escenas: [] } }), investigar: falsaInvestigacion(), esperaReintentoMs: 1 });
  assert.ok(!sin.success && /No encontré escenas/.test(sin.error));
  const todas = await P.prepararEscenas({ fuente: fuente(), minutos: 1, pedirIA: falsaIA({ fiscal: () => v('se cae', { autoria: 'no' }) }), investigar: falsaInvestigacion(), esperaReintentoMs: 1 });
  assert.ok(!todas.success && /tumbó todas las escenas/.test(todas.error));
  const e = await preparado(falsaIA({ gancho: { ...GANCHO, citaGiro: 'esto no lo dice el texto en ningún momento' } }));
  assert.strictEqual(e.giro, '');
  assert.ok(e.avisos.some(a => /El giro no se usa/.test(a)));
});

test('preparar: sin ningún ángulo válido hay uno de reserva con la pregunta del estilo; y se para si se cancela', async () => {
  const e = await preparado(falsaIA({ gancho: { angulos: [{ gancho: 'Imagina que robas un banco', supongamos: '' }], giro: '' } }));
  assert.strictEqual(e.angulos.length, 1);
  assert.match(e.angulos[0].gancho, /^¿Qué pasaría legalmente si/);
  const control = { cancelado: false };
  const r = await P.prepararEscenas({ fuente: fuente(), minutos: 1, pedirIA: falsaIA(), investigar: falsaInvestigacion(() => { control.cancelado = true; }), control, esperaReintentoMs: 1 });
  assert.ok(r.cancelado);
});

test('preparar: una investigación que no termina se corta en su tope; esa pena es «cárcel y multa» y el plan sigue', async () => {
  const ia = falsaIA();
  const e = await preparado(ia, () => new Promise(() => {}), 1, { plazoInvestigarMs: 30 });
  assert.deepStrictEqual(e.escenas.map(x => [x.delito, x.pena]), [['robo', 'cárcel y multa'], ['privación ilegal de la libertad', 'cárcel y multa']]);
  assert.ok(e.avisos.some(a => /No se pudo investigar la pena de «robo» \(La investigación tardó más de/.test(a)));
  assert.ok(!ia.llamadas.some(l => l.sistema.includes('revisor de penas')));
  assert.strictEqual(e.angulos.length, 2);
  assert.match(P.promptGancho(e.escenas, [], 'x'), /Nunca sobre lo que parece delito y no lo es/);
});

test('IA: una llamada que falla se repite una vez; una que no responde se corta en su plazo', async () => {
  let k = 0;
  const base = falsaIA();
  const ia = async (s, p, m) => { if (k++ === 0) throw new Error('503'); return base(s, p, m); };
  const e = await preparado(ia);
  assert.strictEqual(e.escenas.length, 2);
  const r = await P.prepararEscenas({ fuente: fuente(), minutos: 1, pedirIA: () => new Promise(() => {}), investigar: falsaInvestigacion(), plazoMs: 30, esperaReintentoMs: 1 });
  assert.ok(!r.success);
  assert.match(r.error, /tardó más de/);
});

// ── 5 · Los textos y la puerta de la reescritura ─────────────────────────────────────────────
test('textos: cada versión con su ángulo; penas en años y «y multa», sin dinero; la condición de grado nunca como «sin esto no hay delito»', async () => {
  const e = await preparado();
  const a = P.textosDeVersion(e, 0).escritor, b = P.textosDeVersion(e, 1).escritor;
  assert.match(a, /El gancho \(esta pregunta, tal cual o casi\): ¿Qué pasaría legalmente si un cajero vaciara la bóveda/);
  assert.match(b, /El gancho \(esta pregunta, tal cual o casi\): ¿Qué pasaría legalmente si alguien encerrara a un guardia/);
  assert.match(a, /Consecuencia legal: robo, lo cometería Bruno Salas\. Por qué: apoderarse de algo ajeno \(«se lleva tres bolsas llenas de billetes»\)/);
  assert.match(a, /Pena: de dos a cuatro años de prisión\. Esa pena depende de esto: «cuando el valor de lo robado exceda de cien veces el salario»/);
  assert.match(a, /nunca digas que sin ella no hay delito/);
  assert.match(a, /Di la pena con los años de prisión y «y multa»: nunca cantidades de dinero/);
  assert.match(a, new RegExp(`unas 170 palabras en total, y como MÁXIMO ${Math.round(170 * 1.15)}`));
  assert.match(a, /el giro es este hecho del final: El gerente le pide la mitad/);
  assert.match(a, /Nunca digas «acto», «escena» ni «plan»/);
  assert.match(P.textosDeVersion(e, 7).escritor, /alguien encerrara/); // una versión de más usa el último ángulo
  assert.match(P.textosDeVersion(e, 0).revisor, /hipotéticos a propósito/);
});

test('puerta: SIN la receta no entra nada del plan; CON ella, un plan válido de escenas o no se escribe', async () => {
  const e = await preparado();
  for (const receta of [undefined, null, '', 'otra-receta']) {
    for (const planLegal of [undefined, null, e, { basura: true }]) {
      assert.deepStrictEqual(P.planParaReescritura({ receta, planLegal, minutos: 1 }), { usar: false });
    }
  }
  const ok = P.planParaReescritura({ receta: 'legal-actos', planLegal: e, minutos: 1, version: 1 });
  assert.strictEqual(ok.usar, true);
  assert.strictEqual(ok.escritor, P.textosDeVersion(e, 1).escritor);
  const err = o => P.planParaReescritura({ receta: 'legal-actos', minutos: 1, ...o }).error || '';
  assert.match(err({ planLegal: undefined }), /no llegó ninguno válido/);
  assert.match(err({ planLegal: { ...e, version: 1 } }), /no llegó ninguno válido/); // un plan viejo, de los de actos
  assert.match(err({ planLegal: { ...e, escenas: [] } }), /no llegó ninguno válido/);
  assert.match(err({ planLegal: e, minutos: 3 }), /se hizo para 1 minuto/);
  assert.match(err({ planLegal: e, esIdea: true }), /necesita una historia/);
});

test('guardar: el plan va a plan-legal.json del proyecto, entero, y se puede leer otra vez', async () => {
  const e = await preparado();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-legal-proyecto-'));
  tmps.push(dir);
  const ruta = P.guardarPlanLegal(dir, e);
  const leido = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  assert.ok(P.esEstadoPlanLegal(leido));
  assert.ok(P.planParaReescritura({ receta: 'legal-actos', planLegal: leido, minutos: 1 }).usar);
  assert.ok(!fs.existsSync(ruta + '.tmp'));
});

// ── 6 · El guion escrito ─────────────────────────────────────────────────────────────────────
const GUION = [
  '¿Qué pasaría legalmente si un cajero vaciara la bóveda de su propio banco?',
  'Supongamos que el gerente lo denuncia.',
  'En el primer acto, Bruno abre la bóveda con una llave robada y una pistola.',
  'El fiscal lo acusa de robo: de dos a cuatro años de prisión y multa.',
  'Imagina que tú eres Bruno.',
  '¿Por qué encaja?',
  'Además es una estafa al banco, con diez años de prisión.',
  'Al final, el gerente le pide la mitad del dinero.'
].join(' ');

test('revisar guion: «tú» (también «tuyo»), «acto», preguntas que no son el gancho, delito y pena fuera del plan', async () => {
  const e = await preparado();
  const r = P.revisarGuion(GUION, e, 0);
  assert.ok(r.segundaPersona >= 1);
  assert.deepStrictEqual(r.meta, ['acto']);
  assert.deepStrictEqual(r.preguntasAjenas, ['¿Por qué encaja?']);
  assert.deepStrictEqual(r.delitosFuera, ['estafa']);
  assert.deepStrictEqual(r.penasSinRespaldo, ['diez años de prisión']);
  assert.strictEqual(r.ganchoMal, '');
  assert.strictEqual(P.revisarGuion('Algo que no es tuyo.', e).segundaPersona, 1);
  assert.strictEqual(P.revisarGuion('Bruno imagina que nadie lo ve.', e).segundaPersona, 0);
  const f = P.fallosDelGuion(r, e).join('\n');
  assert.match(f, /dice «acto»/);
  assert.match(f, /La única pregunta es la del gancho/);
});

test('revisar guion: «clavado» no es «lavado»; «sobornos» vale con un cohecho en el plan; los hechos de la propia escena se cuentan', async () => {
  const e = await preparado();
  assert.deepStrictEqual(P.revisarGuion('Hay un colchón clavado en una estatua.', e).delitosFuera, []);
  assert.deepStrictEqual(P.revisarGuion('No le interesan sus sobornos.', e).delitosFuera, ['soborno']);
  const c = copia(e);
  c.escenas[0].delito = 'cohecho';
  assert.deepStrictEqual(P.revisarGuion('No le interesan sus sobornos.', c).delitosFuera, []);
  assert.deepStrictEqual(P.revisarGuion('El guardia descubrió el fraude.', c).delitosFuera, ['fraude']);
  c.escenas[1].escena = 'Bruno encierra al guardia que descubrió su fraude.';
  assert.deepStrictEqual(P.revisarGuion('El guardia descubrió el fraude.', c).delitosFuera, []);
});

test('aplicar cambios: solo frases que están una vez tal cual; un «$» no rompe el reemplazo; sin cifras nuevas', () => {
  const g = 'Bruno paga $100 en efectivo. Bruno se va. Bruno se va.';
  const r = P.aplicarCambios(g, [
    { original: 'Bruno paga $100 en efectivo.', nuevo: 'Bruno paga $& y $$ en efectivo.' },
    { original: 'Bruno se va.', nuevo: 'Se marcha.' },
    { original: 'no existe', nuevo: 'x' },
    { original: 'Bruno paga', nuevo: 'Bruno paga 9000' }], []);
  assert.strictEqual(r.texto, 'Bruno paga $& y $$ en efectivo. Bruno se va. Bruno se va.');
  assert.deepStrictEqual(r.descartados.map(d => d.por), ['la frase sale 2 veces y no se sabe cuál', 'la frase no está tal cual en el guion', 'mete una cifra que no está en el plan']);
});

test('guion: el verificador quita lo añadido por número de frase, los arreglos limpian el resto, y nunca empeora', async () => {
  const verificador = { frases: [{ f: 3, anadido: 'y una pistola', nueva: 'En el primer acto, Bruno abre la bóveda con una llave robada.', porque: 'ningún bloque habla de una pistola' }] };
  const arreglos = { arreglos: [
    { original: 'En el primer acto, Bruno abre la bóveda con una llave robada.', nuevo: 'Bruno abre la bóveda con la llave del gerente.' },
    { original: 'Imagina que tú eres Bruno.', nuevo: 'Bruno no lo piensa dos veces.' },
    { original: '¿Por qué encaja?', nuevo: 'Encaja porque se lleva lo que no es suyo.' },
    { original: 'Además es una estafa al banco, con diez años de prisión.', nuevo: 'Y no le basta con eso.' }] };
  const ia = falsaIA({ verificador, arreglos });
  const e = await preparado(ia);
  const r = await P.revisarGuionLegal({ guion: GUION, estado: e, version: 0, pedirIA: ia, esperaReintentoMs: 1 });
  assert.strictEqual(r.hechos.length, 1);
  assert.doesNotMatch(r.guion, /pistola|estafa|tú|diez años|acto|¿Por qué/);
  assert.deepStrictEqual(r.fallosFinales, []);
  const peor = falsaIA({ arreglos: { arreglos: [{ original: 'Al final, el gerente le pide la mitad del dinero.', nuevo: 'En México, al final, el gerente le pide la mitad del dinero.' }] } });
  const e2 = await preparado(peor);
  const r2 = await P.revisarGuionLegal({ guion: GUION, estado: e2, version: 0, pedirIA: peor, verificar: false, esperaReintentoMs: 1 });
  assert.strictEqual(r2.guion, GUION);
  assert.ok(r2.avisos.some(a => /dejaban el guion peor/.test(a)));
});
