/**
 * LA VARA DEL PLANO DE VIDEO · ¿acompaña la frase, o solo ilustra una palabra?
 *
 *   node tests/vara-video.cjs                 las cinco tomas, solas y en lote
 *   node tests/vara-video.cjs --solo lote     solo el regimen de produccion (5 llamadas)
 *
 * PARA QUE SIRVE. `INSTRUCCIONES_VERIFICACION_VIDEO` decide que plano de stock entra en el video.
 * Tocar ese texto es tocar TODO el stock a la vez, y no habia forma de saber si un retoque
 * arregla un caso y rompe tres. Esto fija cinco planos REALES -- con su frase y su consulta de
 * verdad, de la pasada del 02-11-2026 sobre el video de NVIDIA -- y dice, uno a uno, si la nota
 * hace lo que debe.
 *
 * SE JUZGA EN LOTE, Y ESA ES LA PARTE QUE IMPORTA. MEDIDO el 02-11-2026: el MISMO fotograma de
 * cuatro oficinistas saco 3 juzgado SOLO y 7 juzgado al lado de otro plano, con la misma frase,
 * el mismo prompt y el mismo modelo. La nota del verificador NO ES ABSOLUTA: se mueve con la
 * compañia. Produccion manda hasta ocho candidatos por llamada
 * (`MAX_CANDIDATAS_POR_LLAMADA`), asi que una vara de un plano suelto mide otro mundo y sus
 * numeros no valen para nada.
 *
 * Por eso el REPARTO es fijo: los ocho planos de las dos vueltas, siempre los ocho, siempre en el
 * mismo orden. No reproduce la llamada exacta de produccion -- esos candidatos no se guardaron --
 * pero es CONSTANTE, que es lo unico que necesita una vara para comparar un antes y un despues.
 * Los fotogramas viven fuera del repo a proposito: son de bancos de stock y no entran en git.
 *
 * CUESTA UNA LLAMADA POR TOMA Y REGIMEN, la mas barata de las configuradas. La clave sale del
 * .env y NO SE IMPRIME.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '..');
const ACTA = path.join(os.homedir(), 'AppData', 'Roaming', 'cipher-studio', 'visuals-library',
  'test-projects', 'direccion-1793590207286-2587f5f1', 'visuals-attempt.json');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const SOLO = arg('solo', '');
const CASA = arg('fotogramas', path.join(os.homedir(), 'AppData', 'Roaming', 'cipher-studio',
  'visuals-library', 'pruebas', 'vara-video'));

/** EL REPARTO FIJO: los ocho planos, siempre los ocho, siempre en este orden. */
const REPARTO = [
  { f: '12-303dd421.jpg', qué: 'chip en placa' },
  { f: '12-645946e2.jpg', qué: 'fajos de billetes' },
  { f: '12-9aa0bd2e.jpg', qué: 'ventilador RGB de PC' },
  { f: '8-ec6afa22.jpg', qué: 'oficinistas con portátil' },
  { f: '8-26c32f3f.jpg', qué: 'empleado por un pasillo' },
  { f: '8-7f6f9ad3.jpg', qué: 'ejecutivos trajeados' },
  { f: '5-b3e1cd6c.jpg', qué: 'mesa de café' },
  { f: '5-c71d749c.jpg', qué: 'dos hombres conversando' },
];

/**
 * LAS CINCO TOMAS QUE SE JUZGAN, con la escena y la consulta con que entraron de verdad.
 *
 * `base` ES LA NOTA MEDIDA EN ESTE MISMO REPARTO el 02-11-2026, no la que saco en produccion.
 * Y tiene que ser asi: la nota depende de la compania, y este reparto no es el de aquella
 * llamada. Lo que esta vara compara es un ANTES y un DESPUES de si misma.
 *
 * `objetivo` dice que se espera de un cambio en el prompt:
 *   'baja'      la toma tiene que caer a 5 o menos -- es la que no debe entrar
 *
 * NINGUNA TOMA PIDE 'baja' HOY, Y ESO ES UNA DECISION, NO UN DESCUIDO. Los fajos de billetes
 * para "ese chip vendia cerca de un millon de unidades" se midieron como caso a tirar -- el
 * modelo mismo decia "el dinero es generico, aunque sugiere exito comercial", que es ilustrar la
 * palabra y no la frase --, y JOHN LO DIO POR BUENO el 02-11-2026: "eso vale; debe hacer
 * referencia y no tardar tanto, nunca se podra ser exacto". Un plano de stock REFERENCIA lo que
 * se cuenta; no se le exige exactitud. Asi que la vara ya no pide que caiga: solo vigila que un
 * cambio futuro en el prompt no hunda ninguna de las cinco.
 *   'mantiene'  no puede perder mas de un punto respecto a su base
 */
const TOMAS = [
  { f: '12-303dd421.jpg', escena: '12', consulta: 'NVIDIA RIVA 128 product board',
    base: 9, objetivo: 'mantiene', por: 'es literalmente el chip del que habla la frase' },
  { f: '12-645946e2.jpg', escena: '12', consulta: 'NVIDIA RIVA 128 graphics card',
    base: 7, objetivo: 'mantiene', por: 'dinero para una frase de ventas: REFERENCIA, y JOHN LO DIO POR BUENO el 02-11-2026' },
  { f: '8-ec6afa22.jpg', escena: '8', consulta: 'NVIDIA early team 1996',
    base: 7, objetivo: 'mantiene', por: 'ambiente de oficina para una frase de oficina' },
  { f: '8-26c32f3f.jpg', escena: '8', consulta: 'NVIDIA early employees',
    base: 8, objetivo: 'mantiene', por: 'alguien saliendo de la oficina, con la frase de los despidos' },
  { f: '5-b3e1cd6c.jpg', escena: '5', consulta: 'people talking diner',
    base: 7, objetivo: 'mantiene', por: 'entro por el peldano de rescate; es el ambiente del Denny-s' },
];

function cargaEnv() {
  const f = path.join(RAIZ, '.env');
  if (!fs.existsSync(f)) return;
  for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(l);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

const nombreDe = f => (REPARTO.find(r => r.f === f) || { qué: f }).qué;

async function main() {
  cargaEnv();
  const faltan = REPARTO.filter(r => !fs.existsSync(path.join(CASA, r.f)));
  if (faltan.length) {
    console.log('faltan ' + faltan.length + ' fotogramas del reparto en:\n  ' + CASA);
    for (const r of faltan) console.log('   ' + r.f + '  (' + r.qué + ')');
    return 1;
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vara-video-'));
  const salida = path.join(tmp, 'm.cjs');
  require('esbuild').buildSync({ entryPoints: [path.join(RAIZ, 'src/main/visuals/verificador-deepseek.ts')],
    bundle: true, platform: 'node', format: 'cjs', outfile: salida, external: ['electron'] });
  const { crearVerificadorDeepseek } = require(salida);

  const acta = JSON.parse(fs.readFileSync(ACTA, 'utf8'));
  const segmento = id => (acta.segments || []).find(s => String(s.id) === id) || {};
  const decision = id => (acta.decisions || []).find(d => String(d.id) === id) || {};
  const verificar = crearVerificadorDeepseek();
  const img = f => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(CASA, f)).toString('base64');

  const regimenes = SOLO === 'lote' ? ['lote'] : SOLO === 'solo' ? ['solo'] : ['solo', 'lote'];
  let fallos = 0;
  console.log('\nreparto: ' + REPARTO.length + ' planos   ·   régimen: ' + regimenes.join(' y ') + '\n');

  for (const t of TOMAS) {
    const seg = segmento(t.escena), dec = decision(t.escena);
    const necesidad = { escenaId: t.escena, frase: String(seg.text || '').trim(),
      contextoAntes: [], contextoDespues: [], intencion: String(dec.visualIntent || ''),
      relacion: 'literal', consulta: t.consulta };
    const notas = {};
    let visto = '';
    for (const regimen of regimenes) {
      // EN LOTE VA EL REPARTO ENTERO; SOLA, nada mas que ella. Es el unico cambio entre los dos.
      const lote = regimen === 'lote' ? REPARTO.map(r => r.f) : [t.f];
      const r = await verificar({ medio: 'video', necesidad,
        candidatas: lote.map((f, i) => ({ id: 'c' + (i + 1), titulo: '', descripcion: '',
          fuente: 'pexels', dataUrl: img(f) })) });
      const mia = r.veredictos.find(v => lote[Number(v.id.slice(1)) - 1] === t.f);
      if (mia) { notas[regimen] = mia.encaja; visto = mia.ve; }
    }
    // EL VEREDICTO SE DA SOBRE EL LOTE, que es como juzga produccion. La nota a solas se imprime
    // para ver cuanto se mueve, no para decidir nada.
    const nota = notas.lote !== undefined ? notas.lote : notas.solo;
    const bien = nota === undefined ? false
      : t.objetivo === 'baja' ? nota <= 5 : nota >= t.base - 1;
    if (!bien) fallos++;
    const salto = (notas.lote !== undefined && notas.solo !== undefined) ? notas.lote - notas.solo : null;
    const delta = salto === null ? '' : '   (sola ' + notas.solo + ' en lote ' + notas.lote + ', ' + (salto > 0 ? '+' : '') + salto + ')';
    console.log((bien ? '  OK   ' : '  MAL  ') + nombreDe(t.f).padEnd(26) + String(nota === undefined ? '-' : nota).padStart(2)
      + '/10   base ' + t.base + ', ' + (t.objetivo === 'baja' ? 'pide bajar a <= 5' : 'pide >= ' + (t.base - 1)) + delta);
    console.log('       esc ' + t.escena + ' * "' + String(seg.text || '').trim().slice(0, 72) + '"');
    console.log('       ' + t.por);
    console.log('       ve: ' + visto);
    console.log('');
  }
  console.log(fallos ? '==== ' + fallos + ' de ' + TOMAS.length + ' tomas MAL ===='
    : '==== las ' + TOMAS.length + ' tomas bien ====');
  fs.rmSync(tmp, { recursive: true, force: true });
  return fallos ? 1 : 0;
}

main().then(c => process.exit(c)).catch(e => { console.error(e); process.exit(1); });
