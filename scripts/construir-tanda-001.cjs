// Construye los presets y el indice de la tanda 001 (R29-R48) a partir de una tabla de datos.
//
// Lo escrito a mano es el MOTOR (`packages/r29-r48/scene.js`); esto genera lo demas y calcula el
// `engineSHA256`, que hay que recalcular cada vez que cambia el motor. Despues:
//   node scripts/validar-tanda-plantillas.cjs plantillas/tanda-001 --canvas <node_modules>
//
// Reglas de la tanda (brief-codex-plantillas.md): todo texto variable es `title` o `labels`;
// todo lo que lleva significado visual es un hueco de imagen reemplazable; el `role` de cada
// hueco es NEUTRO respecto al tema porque Cipher lo anade a la consulta de busqueda de imagenes.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const RAIZ = path.join(__dirname, '..', 'plantillas', 'tanda-001');
const PAQUETE = 'r29-r48';
const TEAL = '#41debc', BLUE = '#55b7ff', ORANGE = '#ff955f', GOLD = '#e8c77d';

// id, nombre, familia, descripcion (lo que ve Jev), tags, acento, titulo y rotulos de muestra, huecos.
const T = [
  ['R29', 'Regla y excepción', 'regla-excepcion', 'Presentar una regla general y una excepción que la contradice o la matiza, con la excepción como tarjeta destacada.',
    ['regla', 'excepcion', 'norma', 'caso-especial', 'contradiccion'], TEAL, ['Hay una regla,', 'y una excepción.'], ['REGLA', 'EXCEPCIÓN'], []],
  ['R30', 'Bifurcación por condición', 'bifurcacion-condicion', 'Mostrar que una condición abre dos caminos: si ocurre una cosa pasa A y si no ocurre, pasa B.',
    ['condicion', 'si-entonces', 'bifurcacion', 'dos-caminos', 'decision'], BLUE, ['Si ocurre esto,', 'hay dos caminos.'], ['CONDICIÓN', 'SÍ', 'NO'], []],
  ['R31', 'Lo visible y lo oculto', 'visible-oculto', 'Contrastar lo que se ve a simple vista con lo que hay detrás: causas, esfuerzo o procesos que no se muestran.',
    ['visible', 'oculto', 'detras', 'apariencia', 'causas-ocultas'], GOLD, ['Parece simple,', 'pero detrás hay más.'], ['VISIBLE', 'DETRÁS'],
    [['visible', 'lo visible: la imagen principal de la escena, lo que se ve a simple vista']]],
  ['R32', 'Resultado diferido', 'resultado-diferido', 'Relacionar una acción de hoy con un resultado que llega más tarde, cuando el efecto no es inmediato.',
    ['ahora', 'despues', 'efecto-diferido', 'paciencia', 'largo-plazo'], TEAL, ['Lo que haces hoy', 'se verá después.'], ['AHORA', 'MÁS ADELANTE'],
    [['ahora', 'el punto de partida: la acción o situación de ahora'], ['despues', 'el resultado: lo que ocurre más adelante como consecuencia']]],
  ['R33', 'Cuello de botella', 'cuello-botella', 'Explicar que muchas entradas se frenan en un único punto limitante que condiciona la salida de todo el sistema.',
    ['cuello-de-botella', 'limite', 'sistema', 'flujo', 'restriccion'], ORANGE, ['El sistema se frena', 'en un solo punto.'], ['ENTRAN', 'LÍMITE', 'SALIDA'], []],
  ['R34', 'Carga acumulada', 'carga-acumulada', 'Mostrar cómo pequeñas tareas o mensajes se van apilando hasta volverse una carga pesada.',
    ['acumulacion', 'carga', 'pendientes', 'sobrecarga', 'pequenas-tareas'], GOLD, ['Una carga pequeña', 'se vuelve pesada.'], ['MENSAJE', 'PENDIENTE', 'TAREA'], []],
  ['R35', 'Interrupciones del foco', 'interrupciones-foco', 'Mostrar a alguien que avanza hacia una meta y es desviado por avisos y ruido que lo apartan de su foco.',
    ['foco', 'distraccion', 'interrupciones', 'meta', 'ruido'], BLUE, ['Ibas hacia la meta,', 'y algo te apartó.'], ['FOCO', 'META', 'AVISO', 'RUIDO'], []],
  ['R36', 'Corrección de rumbo', 'correccion-rumbo', 'Mostrar que nos desviamos de la ruta hacia la meta y la corregimos: error, ajuste y retomar el camino.',
    ['desvio', 'correccion', 'ajuste', 'rumbo', 'meta'], TEAL, ['Nos desviamos.', 'Ajustamos la ruta.'], ['DESVÍO', 'CORRECCIÓN', 'META'], []],
  ['R37', 'Intercambio de prioridades', 'intercambio-prioridades', 'Mostrar que elegir una prioridad implica ceder otra: un lado gana espacio y el otro lo pierde.',
    ['prioridad', 'renuncia', 'trade-off', 'elegir', 'costo-de-oportunidad'], ORANGE, ['Para elegir esto,', 'cedemos aquello.'], ['PRIORIDAD', 'CEDER'],
    [['prioridad', 'lo que se prioriza: la imagen del lado que gana espacio']]],
  ['R38', 'Barrera protectora', 'barrera-protectora', 'Mostrar una regla o límite que protege algo esencial frente a riesgos que llegan desde fuera.',
    ['proteccion', 'barrera', 'limite', 'riesgo', 'regla'], BLUE, ['Una regla protege', 'lo esencial.'], ['RIESGO', 'BARRERA', 'CUIDAR'],
    [['esencial', 'lo esencial que se protege: la imagen de aquello que se cuida']]],
  ['R39', 'Efecto dominó', 'efecto-domino', 'Mostrar una cadena donde un primer gesto provoca el cambio siguiente, y así hasta un efecto final.',
    ['efecto-domino', 'cadena', 'causa-efecto', 'consecuencias', 'reaccion'], GOLD, ['Un gesto inicia', 'una cadena.'], ['INICIO', 'CAMBIO', 'EFECTO'], []],
  ['R40', 'Requisitos de entrada', 'requisitos-entrada', 'Mostrar los requisitos que hay que cumplir antes de poder entrar o empezar: condición, recurso y acuerdo.',
    ['requisitos', 'entrada', 'condiciones', 'prerrequisitos', 'acceso'], TEAL, ['Antes de entrar,', 'hace falta esto.'], ['CONDICIÓN', 'RECURSO', 'ACUERDO'], []],
  ['R41', 'Urgente frente a importante', 'urgente-importante', 'Contrastar lo urgente, que reclama atención ya, con lo importante, que orienta hacia la meta.',
    ['urgente', 'importante', 'prioridades', 'tiempo', 'matriz'], ORANGE, ['Lo urgente grita.', 'La meta orienta.'], ['URGENTE', 'IMPORTANTE'],
    [['urgente', 'lo urgente: la imagen de aquello que reclama atención inmediata']]],
  ['R42', 'Traspaso de responsabilidad', 'traspaso-responsabilidad', 'Mostrar el relevo entre dos partes: quien entrega y quien recibe y continúa, sin que se pierda lo importante.',
    ['relevo', 'traspaso', 'delegar', 'responsabilidad', 'continuidad'], BLUE, ['Una mano entrega.', 'Otra continúa.'], ['ORIGEN', 'RELEVO'], []],
  ['R43', 'Umbral de cambio', 'umbral-cambio', 'Mostrar presión que se acumula sobre algo que parece inmóvil hasta que supera el umbral y cede.',
    ['umbral', 'presion', 'punto-de-quiebre', 'cambio-subito', 'acumulacion'], ORANGE, ['Parece inmóvil.', 'Hasta que cede.'], ['PRESIÓN', 'UMBRAL', 'CAMBIO'], []],
  ['R44', 'Fuerzas en conflicto', 'fuerzas-conflicto', 'Mostrar dos fuerzas opuestas, impulso y resistencia, que actúan sobre lo mismo y deciden el resultado.',
    ['conflicto', 'impulso', 'resistencia', 'fuerzas-opuestas', 'tension'], TEAL, ['Dos fuerzas tiran', 'del mismo cambio.'], ['IMPULSO', 'RESISTENCIA', 'RESULTADO'], []],
  ['R45', 'Palanca y apoyo', 'palanca-apoyo', 'Mostrar que un pequeño gesto con el apoyo adecuado mueve algo grande o difícil: el efecto palanca.',
    ['palanca', 'apalancamiento', 'apoyo', 'esfuerzo-pequeno', 'gran-efecto'], GOLD, ['Un pequeño apoyo', 'mueve lo difícil.'], ['GESTO', 'APOYO', 'CAMBIO'], []],
  ['R46', 'Estímulo y respuesta', 'estimulo-respuesta', 'Mostrar que una señal o estímulo llega a un sistema y este responde: causa inmediata y reacción.',
    ['estimulo', 'respuesta', 'senal', 'reaccion', 'sistema'], BLUE, ['Llega una señal.', 'El sistema responde.'], ['ESTÍMULO', 'RESPUESTA'], []],
  ['R47', 'Inercia del hábito', 'inercia-habito', 'Mostrar un hábito que, una vez puesto en marcha, sigue girando solo gracias a su inercia.',
    ['habito', 'inercia', 'continuidad', 'rutina', 'impulso-inicial'], GOLD, ['Lo pones en marcha,', 'y sigue girando.'], ['INICIO', 'INERCIA', 'CONTINUAR'], []],
  ['R48', 'Abanico de posibilidades', 'abanico-posibilidades', 'Mostrar que desde un mismo punto hay varios desenlaces posibles, cada uno con su propio camino.',
    ['posibilidades', 'alternativas', 'escenarios', 'desenlaces', 'opciones'], BLUE, ['Hay más de un', 'desenlace posible.'], ['POSIBILIDAD A', 'POSIBILIDAD B', 'POSIBILIDAD C'], []],
];

// RANURAS DE ICONO (`icons.<clave>` en la escena).
//
// POR QUE EXISTEN. Las quince plantillas sin hueco de foto no lo tienen a proposito: hablan de
// IDEAS -- una regla, un cuello de botella, dos fuerzas tirando -- y de una idea no hay
// fotografia; buscarla produce relleno (un trofeo para "lo tiene todo", una mancuerna para "ser
// fuerte"). Pero sin nada propio del tema dibujan siempre la misma geometria, hable el guion de
// lo que hable. MEDIDO en un video real: 10 de 32 escenas fueron diagramas, descritos como
// "genericos, no comunican nada".
//
// QUE ES UNA RANURA. Un sitio que el motor YA dibujaba -- una estrella generica, un disco, un
// rectangulo vacio -- o un hueco muerto medido en la composicion. Son OPCIONALES: sin icono se
// pinta lo de siempre y la escena sale identica al pixel a como salia antes (comprobado: 15/15).
//
// NO VAN EN LOS PRESETS. Un icono fijo en el preset seria un objeto fijo -- justo lo que la tanda
// prohibe --: saldria el mismo dibujo en todos los videos. Los elige el director por escena.
//
// El `role` lo lee una persona para entender el sitio. Quien ELIGE el nombre es el director, y
// para eso esta `funcion`, que es lo unico que hace esto posible sin una llamada extra:
//
//   EL DIRECTOR ELIGE ANTES DE SABER QUE PLANTILLA TOCA. El orden es director -> Jev elige
//   plantilla -> render, asi que cuando el director responde todavia no existen estas ranuras y
//   no puede rellenarlas por nombre. Lo que SI puede contestar mirando solo la frase son cuatro
//   cosas que no dependen de la plantilla:
//
//     sujeto     de que habla la frase
//     contrario  que se le opone, la rompe o viene despues
//     meta       hacia donde va
//     opciones   las alternativas que nombra (hasta tres)
//
//   Cada ranura declara CUAL de esas cuatro le corresponde, y el orquestador las empareja. El
//   `respaldo` es la segunda opcion cuando el director no dio la primera: en R36 la unica ranura
//   es la meta, y si la frase no nombra ninguna vale el sujeto antes que quedarse sin icono.
//
// El nombre es de lucide: en ingles, minusculas y guiones (`graduation-cap`).
const ICONOS = {
  R29: [['regla', 'el asunto del que habla la regla general', 'sujeto'],
        ['excepcion', 'lo que rompe esa regla o se sale de la norma', 'contrario']],
  R30: [['si', 'lo que ocurre cuando la condición SÍ se cumple', 'sujeto'],
        ['no', 'lo que ocurre cuando NO se cumple', 'contrario']],
  R33: [['entra', 'lo que llega en cantidad y hace cola ante el límite', 'sujeto']],
  R34: [['carga', 'la unidad que se va apilando hasta volverse pesada', 'sujeto']],
  R35: [['foco', 'aquello en lo que se estaba concentrado', 'sujeto'],
        ['meta', 'la meta hacia la que se avanzaba', 'meta'],
        ['interrupcion', 'lo que interrumpe y aparta del foco', 'contrario']],
  R36: [['meta', 'la meta hacia la que se corrige el rumbo', 'meta', 'sujeto']],
  R39: [['inicio', 'el primer hecho que desencadena la cadena', 'sujeto']],
  R40: [['destino', 'aquello a lo que se quiere entrar y que exige requisitos', 'meta', 'sujeto']],
  R42: [['origen', 'quien entrega o hace la primera parte', 'sujeto'],
        ['relevo', 'quien recoge y continúa', 'contrario']],
  R43: [['presion', 'lo que presiona de forma sostenida hasta que algo cede', 'sujeto']],
  R44: [['objeto', 'aquello que las dos fuerzas se disputan', 'sujeto']],
  R45: [['carga', 'lo pesado o difícil que la palanca consigue mover', 'sujeto']],
  R46: [['estimulo', 'la señal que llega', 'sujeto'], ['respuesta', 'la reacción que provoca', 'contrario']],
  R47: [['habito', 'el hábito o rutina que sigue girando por inercia', 'sujeto']],
  R48: [['opcion1', 'el primer desenlace posible', 'opcion1'], ['opcion2', 'el segundo desenlace posible', 'opcion2'],
        ['opcion3', 'el tercer desenlace posible', 'opcion3']],
};
const FUNCIONES = new Set(['sujeto', 'contrario', 'meta', 'opcion1', 'opcion2', 'opcion3']);

const escribir = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n'); };

// El catalogo de iconos y su dibujante viven en `plantillas/comun/`, pero el motor los lee desde
// SU propia carpeta: el instalador copia `packages/` y `presets/`, no `comun/`. Se copian aqui en
// vez de a mano para que las dos copias no puedan separarse sin que nadie se entere.
for (const f of ['iconos.json', 'dibujar-icono.js']) {
  const origen = path.join(__dirname, '..', 'plantillas', 'comun', f);
  if (!fs.existsSync(origen)) throw new Error('Falta ' + origen + ' (genéralo con scripts/construir-catalogo-iconos.cjs)');
  fs.copyFileSync(origen, path.join(RAIZ, 'packages', PAQUETE, f));
}

const motor = path.join(RAIZ, 'packages', PAQUETE, 'scene.js');
const sha = crypto.createHash('sha256').update(fs.readFileSync(motor)).digest('hex');

const plantillas = T.map(([id, name, family, description, tags, accent, title, labels, slots]) => {
  const images = {}, fit = {};
  for (const [key] of slots) { images[key] = 'assets/muestra.jpg'; fit[key] = 'cover'; }
  escribir(path.join(RAIZ, 'presets', id + '.json'), {
    schemaVersion: 1, width: 1080, height: 1920, fps: 30, background: 'assets/fondo-negro.png',
    palette: { blue: BLUE, orange: ORANGE, teal: TEAL },
    scenes: [{ id, name, family, duration: 3, title, accent, labels, images, fit }],
  });
  return {
    id, version: '1.0.0', name, enabled: true, selectionEligible: true, description, family, tags,
    format: { width: 1080, height: 1920, fps: 30, aspectRatio: '9:16' },
    duration: { defaultSeconds: 3, supportedByFillerSeconds: [1, 15] },
    implementation: { package: 'packages/' + PAQUETE, engine: `packages/${PAQUETE}/scene.js`, engineSHA256: sha,
      renderer: `packages/${PAQUETE}/render.cjs`, preset: `presets/${id}.json`, configContract: 'r-scenes' },
    editableFields: [
      { path: 'title', type: 'string[]', count: 2, maxCharsPerItem: 55 },
      { path: 'accent', type: 'hex-color' },
      { path: 'labels', type: 'string[]', count: labels.length, maxCharsPerItem: 14 },
    ],
    imageSlots: slots.map(([key, role]) => ({ path: 'images.' + key, role, kind: 'photo', required: true,
      bindingKey: key, fitModes: ['cover', 'contain'] })),
    // Aparte de `imageSlots` a proposito: ese array es lo que dispara la busqueda de FOTOS en
    // cinco sitios del codigo, y un icono no se busca ni se descarga ni se verifica.
    iconSlots: (ICONOS[id] || []).map(([key, role, funcion, respaldo]) => ({ path: 'icons.' + key, role,
      kind: 'icon', required: false, bindingKey: key, catalog: 'lucide',
      funcion, ...(respaldo ? { respaldo } : {}) })),
    constraints: [
      'Todo el texto es editable: `title` (2 líneas) y `labels` (≤14 caracteres). No hay texto fijo.',
      'Un rótulo vacío no dibuja su píldora; un hueco de imagen sin imagen muestra un marco neutro.',
      'Metáfora visual para animar, no datos cuantitativos: no inventar cifras ni fuentes.',
      'Las ranuras de `iconSlots` son opcionales: sin icono la escena se dibuja igual que siempre.',
    ],
    fixedElements: [],
  };
});

escribir(path.join(RAIZ, 'metadata', 'indice-plantillas.json'), {
  schemaVersion: '1.0.0', catalogId: 'cipher-animated-templates', catalogVersion: 'tanda-001', templates: plantillas });
// Una clave de ICONOS que no corresponda a ninguna plantilla seria una ranura que nadie dibuja.
const sinPlantilla = Object.keys(ICONOS).filter(id => !T.some(f => f[0] === id));
if (sinPlantilla.length) throw new Error('ICONOS declara plantillas que no existen: ' + sinPlantilla.join(', '));

// Una `funcion` mal escrita no fallaria: el orquestador no encontraria nada que emparejar y la
// ranura se quedaria vacia en todos los videos, sin que nadie se entere. Por eso se para aqui.
for (const [id, ranuras] of Object.entries(ICONOS))
  for (const [clave, , funcion, respaldo] of ranuras) {
    for (const f of [funcion, respaldo].filter(Boolean))
      if (!FUNCIONES.has(f)) throw new Error(`${id}.${clave}: función desconocida "${f}" (válidas: ${[...FUNCIONES].join(', ')})`);
    // Dos ranuras de la misma plantilla con la misma funcion recibirian el MISMO icono repetido.
    if (ranuras.filter(r => r[2] === funcion).length > 1)
      throw new Error(`${id}: dos ranuras piden "${funcion}", saldría el mismo icono dos veces`);
  }

console.log(`tanda-001: ${plantillas.length} plantillas · motor sha256 ${sha.slice(0, 12)}…`
  + ` · huecos de foto ${plantillas.reduce((n, t) => n + t.imageSlots.length, 0)}`
  + ` · ranuras de icono ${plantillas.reduce((n, t) => n + t.iconSlots.length, 0)}`);
