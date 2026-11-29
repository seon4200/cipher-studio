const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

// El modulo es TypeScript y estos tests corren con node a secas, como los demas bancos del
// repositorio. Se transpila en memoria: no hace falta build ni tocar la app.
const RAIZ = path.resolve(__dirname, '..')
function cargar(rel) {
  const fuente = fs.readFileSync(path.join(RAIZ, rel), 'utf8')
  const js = ts.transpileModule(fuente, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const m = { exports: {} }
  new Function('exports', 'module', 'require', js)(m.exports, m, require)
  return m.exports
}
const D = cargar('src/shared/duracion-guion.ts')
const PLANTILLA = fs.readFileSync(path.join(RAIZ, 'src/prompt-maestro.txt'), 'utf8')

// ── El ritmo medido en los 26 audios ────────────────────────────────────────────────────
test('el ritmo cambia por banda: John habla mas rapido en los cortos', () => {
  assert.strictEqual(D.caracteresPorSegundo(60), 18.1, 'cortos (< 90 s)')
  assert.strictEqual(D.caracteresPorSegundo(120), 15.4, 'medios (90-180 s)')
  assert.strictEqual(D.caracteresPorSegundo(600), 16.5, 'largos (> 180 s)')
  assert.ok(D.caracteresPorSegundo(60) > D.caracteresPorSegundo(120),
    'un corte mas rapido que un medio: si esto se invierte, los tiempos se van')
})

test('cada boton da los caracteres medidos', () => {
  assert.strictEqual(D.caracteresPara(0.5), 543)
  assert.strictEqual(D.caracteresPara(1), 1086)
  assert.strictEqual(D.caracteresPara(3), 2772)
  assert.strictEqual(D.caracteresPara(5), 4950)
  assert.strictEqual(D.caracteresPara(8), 7920)
  assert.strictEqual(D.caracteresPara(15), 14850)
})

test('los seis botones, y crecen', () => {
  assert.deepStrictEqual([...D.DURACIONES], [0.5, 1, 3, 5, 8, 15])
  for (let i = 1; i < D.DURACIONES.length; i++)
    assert.ok(D.caracteresPara(D.DURACIONES[i]) > D.caracteresPara(D.DURACIONES[i - 1]))
})

test('30 segundos: dos bloques, se nombran en segundos y no en «0.5 minutos»', () => {
  const r = D.reglasDeDuracion(0.5)
  assert.match(r, /DOS bloques, no cinco/)
  assert.match(r, /DURACIÓN OBJETIVO: 30 segundos hablados/)
  assert.doesNotMatch(r, /0[.,]5/)
  assert.strictEqual(D.etiquetaDeDuracion(0.5), '30 s')
  assert.strictEqual(D.etiquetaDeDuracion(3), '3 min')
  assert.strictEqual(D.nombreDeDuracion(1), '1 minuto')
})

// ── Lo que escala NO son los actos: son los bucles ──────────────────────────────────────
test('un minuto se organiza en TRES bloques, no en cinco', () => {
  const r = D.reglasDeDuracion(1)
  assert.match(r, /TRES bloques, no cinco/)
  assert.match(r, /UN solo bucle/)
})

test('cinco minutos usa los cinco actos tal cual', () => {
  assert.match(D.reglasDeDuracion(5), /LOS CINCO ACTOS tal como estan escritos|LOS CINCO ACTOS tal como están escritos/)
})

test('los bucles crecen con la duracion', () => {
  assert.match(D.reglasDeDuracion(1), /UN solo bucle/)
  assert.match(D.reglasDeDuracion(3), /DOS bucles/)
  assert.match(D.reglasDeDuracion(8), /CINCO o SEIS bucles/)
  assert.match(D.reglasDeDuracion(15), /NUEVE o DIEZ bucles/)
})

test('la subida de tension del minuto 3-5 solo entra en los largos', () => {
  for (const corto of [1, 3, 5]) assert.doesNotMatch(D.reglasDeDuracion(corto), /SUBE LA TENSION|SUBE LA TENSIÓN/)
  for (const largo of [8, 15]) assert.match(D.reglasDeDuracion(largo), /SUBE LA TENSION|SUBE LA TENSIÓN/)
})

test('la recapitulacion solo entra a partir de 8 minutos', () => {
  for (const corto of [1, 3, 5]) assert.doesNotMatch(D.reglasDeDuracion(corto), /ecapitulaci/i)
  for (const largo of [8, 15]) assert.match(D.reglasDeDuracion(largo), /ecapitulaci/i)
})

test('el limite de caracteres se dice y se dice que es DURO', () => {
  const r = D.reglasDeDuracion(3)
  assert.match(r, /2\.772|2772/)
  assert.match(r, /LIMITE DURO|LÍMITE DURO/)
})

test('el dato real es la intriga, no el adorno: la regla de John esta escrita', () => {
  const r = D.reglasDeDuracion(5)
  assert.match(r, /ESE DATO ES LA INTRIGA, NO EL/)
  assert.match(r, /EFECTO ESPEJO/)
  assert.match(r, /NEURO-TRADUCCI/)
})

// ── El gancho probado (camino A) ────────────────────────────────────────────────────────
// LA REGLA ES DE JOHN (05-11-2026): «el intro del video solo debe usarse unas 5 palabras a lo
// mucho». Antes estas pruebas fijaban lo contrario --15 s literales, «cambian ligeramente» y «lo
// que el original narra se conserva entero»-- y con eso el guion salia el original con otras
// palabras: 70-76 % de copia en un video real, frente a 25-30 % con cinco palabras.
test('del original solo entran sus cinco primeras palabras', () => {
  const b = D.bloqueGanchoProbado('Existe una forma de darle superpoderes a la IA.')
  assert.match(b, /"Existe una forma de darle"/)
  assert.doesNotMatch(b, /superpoderes/)
  assert.match(b, /Son como mucho cinco, y son lo ÚNICO que se/)
})

test('lo demás es de John: no se sigue el orden del original ni se reutilizan sus frases', () => {
  const b = D.bloqueGanchoProbado('Algo que pasó.')
  assert.match(b, /EL GUION ES TUYO/)
  assert.match(b, /No sigas el orden del original ni reutilices sus frases/)
  assert.doesNotMatch(b, /SE CONSERVA ENTERO/)
  assert.doesNotMatch(b, /CAMBIAN LIGERAMENTE/)
})

test('los hechos del original se respetan y no se inventa ninguno', () => {
  const b = D.bloqueGanchoProbado('Algo que pasó.')
  assert.match(b, /Los datos, las/)
  assert.match(b, /no se inventa ninguno que no esté en ella/)
})

test('un gancho más corto que cinco palabras entra entero', () => {
  assert.match(D.bloqueGanchoProbado('¿Por qué duele?'), /"¿Por qué duele\?"/)
})

test('el «tú» es un suelo y la frase puente es propia', () => {
  const r = D.reglasDeDuracion(1)
  // 20-11-2026: «una de cada cuatro», lo medido en sus guiones buenos; «nunca dos frases seguidas» daba sermones.
  assert.match(r, /una de cada cuatro frases le habla al espectador/)
  assert.match(r, /Nunca para reñirlo/)
  assert.doesNotMatch(r, /EFECTO ESPEJO \("Tú"\): (una vez|dos veces|tres veces)/)
  assert.match(r, /una frase TUYA/)
  assert.doesNotMatch(r, /una obligatoria entre bloque y bloque/)
})

test('el cierre del prompt de John es reflexivo y no pide nada', () => {
  assert.match(PLANTILLA, /NO pidas comentarios, ni que te sigan, ni que compartan/)
  assert.doesNotMatch(PLANTILLA, /invite al debate en los comentarios/)
})

test('sin gancho no se inventa bloque', () => {
  assert.strictEqual(D.bloqueGanchoProbado(''), '')
  assert.strictEqual(D.bloqueGanchoProbado('   '), '')
})

// ── Sacar el gancho de los segmentos que ya estan guardados ─────────────────────────────
test('coge las frases de los primeros 15 segundos', () => {
  const seg = [
    { start: 0, end: 2, text: 'Primera.' },
    { start: 2, end: 6, text: 'Segunda.' },
    { start: 14, end: 17, text: 'Tercera.' },
    { start: 40, end: 44, text: 'Lejana.' },
  ]
  const g = D.ganchoDeSegmentos(seg, 15)
  assert.match(g, /Primera\./)
  assert.match(g, /Tercera\./)
  assert.doesNotMatch(g, /Lejana/, 'lo que empieza despues del tope no entra')
})

test('nunca corta a mitad de frase: una frase que empieza dentro entra entera', () => {
  const seg = [{ start: 14, end: 25, text: 'Una frase muy larga que se pasa del tope.' }]
  assert.strictEqual(D.ganchoDeSegmentos(seg, 15), 'Una frase muy larga que se pasa del tope.')
})

test('si la primera frase ya empieza fuera del tope, se devuelve esa sola', () => {
  const seg = [{ start: 30, end: 34, text: 'Arranque tardio.' }]
  assert.strictEqual(D.ganchoDeSegmentos(seg, 15), 'Arranque tardio.',
    'vale mas una frase entera fuera de tiempo que ningun gancho')
})

test('sin segmentos no hay gancho, y no revienta', () => {
  assert.strictEqual(D.ganchoDeSegmentos(undefined, 15), '')
  assert.strictEqual(D.ganchoDeSegmentos([], 15), '')
})

test('acepta startSeconds ademas de start', () => {
  assert.match(D.ganchoDeSegmentos([{ startSeconds: 1, text: 'Vale.' }], 15), /Vale\./)
})

// ── El prompt final ─────────────────────────────────────────────────────────────────────
test('el estilo de John sobrevive entero: no se borra ni una linea suya', () => {
  const out = D.construirPrompt(PLANTILLA, 'EL TEXTO', 5, 'El gancho.')
  // Desde el 20-11-2026 es el prompt maestro «el guionista con conciencia».
  for (const suya of [
    'UN GUIONISTA CON CONCIENCIA',
    'SIGUE EL DINERO',
    'PARALELISMOS, SIEMPRE',
    'Neuro-traducci',
    'TODO LO QUE CUENTO PASÓ',
    'El Efecto Espejo',
    'Gancho Org',
    '5. Cierre',
  ]) assert.ok(out.includes(suya), 'falta del prompt de John: ' + suya)
})

test('las reglas van ANTES de la transcripcion', () => {
  const out = D.construirPrompt(PLANTILLA, 'EL TEXTO', 3, '')
  assert.ok(out.indexOf('LONGITUD Y ORGANIZACI') < out.indexOf('EL TEXTO'),
    'el modelo tiene que leer las reglas con el estilo fresco, antes de ver el texto')
})

test('el marcador se sustituye y no queda rastro', () => {
  const out = D.construirPrompt(PLANTILLA, 'EL TEXTO', 1, 'Gancho.')
  assert.ok(out.includes('EL TEXTO'))
  assert.ok(!out.includes('[TRANSCRIPCIÓN]'))
})

test('sin duracion ni gancho se comporta como antes: solo sustituir', () => {
  const out = D.construirPrompt(PLANTILLA, 'EL TEXTO', null)
  assert.strictEqual(out, PLANTILLA.replace('[TRANSCRIPCIÓN]', 'EL TEXTO'),
    'la forma vieja tiene que seguir dando exactamente lo mismo')
})

test('el camino A mete las dos cosas: reglas y gancho probado', () => {
  const out = D.construirPrompt(PLANTILLA, 'EL TEXTO', 8, 'Arranque real.')
  assert.match(out, /LONGITUD Y ORGANIZACI/)
  assert.match(out, /ESTE V.DEO YA FUNCION/)
  assert.match(out, /Arranque real\./)
})

test('el camino B (guion nuevo) lleva reglas pero NO bloque de gancho', () => {
  const out = D.construirPrompt(PLANTILLA, 'EL TEXTO', 8, '')
  assert.match(out, /LONGITUD Y ORGANIZACI/)
  assert.doesNotMatch(out, /ESTE V.DEO YA FUNCION/)
})

test('si la plantilla pierde el marcador, las reglas siguen entrando', () => {
  const out = D.construirPrompt('Solo estilo, sin marcador.', 'TEXTO', 5, '')
  assert.match(out, /LONGITUD Y ORGANIZACI/, 'no se pierden las reglas por una plantilla rara')
})
