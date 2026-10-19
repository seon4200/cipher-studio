# QUÉ NECESITA UNA PLANTILLA PARA ENTRAR EN CIPHER Y USARSE BIEN

Fecha: 2026-10-18. Rama `checkpoint/cipher-visuales-start-20261015`.

Todo lo de aquí sale de leer el código que decide (`readiness.ts`, `local-catalog.ts`,
`demo.ts`, `jev.ts`) y de medir sobre las 40 plantillas instaladas (`templates-2026-10-14.1`).
Cada afirmación lleva el sitio donde se comprueba. Lo que **no** he verificado va marcado así:
`[SIN VERIFICAR]`.

Complementa a `guia-escalar-plantillas.md` (versiones, puntero, tandas). Aquí está el
contrato de la plantilla en sí.

---

## 0. LO QUE DECIDE SI UNA PLANTILLA FUNCIONA — LAS SEIS REGLAS

```
1  TODO TEXTO QUE SE VE tiene que estar en una de estas claves del preset:
   title · labels · texts · caption · credit · creditUrl.
   Cualquier otra clave con texto NO la escribe nadie y sale el del ejemplo.

2  CADA HUECO DE IMAGEN usa una de estas cuatro formas de ruta:
   images[n] · supports[n] · detailImage · images.clave.
   Otra forma no se puede rellenar y la foto del ejemplo se queda.

3  LA PLANTILLA TIENE QUE VERSE BIEN CON UN HUECO VACÍO.
   Cuando no hay imagen, el hueco se pinta transparente, no con la del ejemplo.

4  LA PUERTA DE CIPHER COMPRUEBA EL MOTOR, NO LA PLANTILLA.
   Una plantilla rota pasa la puerta y falla cuando Jev la elige. Hay que
   renderizarla antes de instalarla.

5  A JEV SOLO LE LLEGAN `description` Y `tags`.
   Si esos dos campos no distinguen la plantilla de sus vecinas, no se elige bien.

6  POR ENCIMA DE ~246 PLANTILLAS ELEGIBLES, LA LLAMADA A JEV FALLA.
   Para llegar a 400-500 hace falta un cambio de código antes (§7).
```

---

## 1. LO QUE HAY HOY

```
40 plantillas · 3 motores · 1080×1920 · 30 fps

familia P   12 plantillas   motor p01-p10 (10) y p17-p35 (2)
            duración: scenes[0].end        ·  ~10 s de render por clip
familia R   28 plantillas   motor r01-r28
            duración: scenes[0].duration   ·  ~4 s de render por clip
```

Huecos de imagen: **59**, todos `required: true`.

```
P · image 25 · photo 4          R · photo 19 · cutout 11

formas de ruta:  images.clave 30 · images[n] 25 · supports[n] 3 · detailImage 1
sin huecos:      R02 R18 R22 R25 R26 R27   (6 plantillas, solo texto o gráfico)
```

Campos editables declarados (cuántas plantillas lo tienen):

```
title 40 · accent 40 · texts.* 28 (todas las R, de 1 a 4 rótulos cada una)
labels 12 (todas las P) · caption 5 (P01–P05) · focusRegion 1 (P03) · values 1 (P09)
```

---

## 2. ESTRUCTURA DE UNA TANDA

```
visuals-library/
  active-resources.json                  puntero: qué versión está activa
  versions/templates-<ver>/
    install-report.json                  LO LEE CIPHER (§3)
    metadata/indice-plantillas.json      LO LEE CIPHER: el catálogo
    metadata/indice-jev.json             NO lo lee la app (derivado, documental)
    metadata/verificacion.json           NO lo lee la app
    metadata/LEEME.md                    NO lo lee la app
    presets/<ID>.json                    un preset por plantilla
    packages/<paquete>/                  motor + assets + fonts + externas/ + package.json
    node_modules/@napi-rs/canvas/        versión EXACTA 0.1.100 (37 MB)
```

`puntero.templatePath` debe ser exactamente `versions/templates-<templateVersion>`
(`readiness.ts:68-69`). Una versión nueva es una carpeta nueva; la vieja queda intacta.

**Espacio:** la versión actual ocupa ~240 MB (packages 202 + node_modules 37). El instalador
anterior usó enlaces duros para 18 ficheros idénticos. Conservar solo la activa y la anterior.

---

## 3. LA ENTRADA DEL ÍNDICE — LO QUE CIPHER EXIGE

Ejemplo real, R04, recortado a lo que se lee:

```json
{
  "id": "R04",                       único; es lo que Jev devuelve
  "enabled": true,                   false = no se ofrece
  "selectionEligible": true,         false = Jev no la ve
  "name": "Dos protagonistas recortados",
  "description": "Relacionar o comparar dos protagonistas con recortes de presencia similar.",
  "tags": ["doble", "recorte"],
  "format": { "width": 1080, "height": 1920, "fps": 30, "aspectRatio": "9:16" },
  "duration": { "defaultSeconds": 3, "supportedByFillerSeconds": [1, 15] },
  "implementation": {
    "package":   "packages/r01-r28",
    "engine":    "packages/r01-r28/scene.js",
    "engineSHA256": "ee8cea60…",     sha256 del fichero del motor (64 hex)
    "renderer":  "packages/r01-r28/render.cjs",
    "preset":    "presets/R04.json",
    "configContract": "r-scenes"
  },
  "editableFields": [ { "path": "title", "type": "string[]", "count": 2, "maxCharsPerItem": 55 }, … ],
  "imageSlots": [ { "path": "images.megumi", "kind": "cutout", "required": true,
                    "fitModes": ["contain"], "bindingKey": "megumi", "role": "…" } ]
}
```

Lo que de verdad filtra, en el código:

```
local-catalog.ts:59   enabled y selectionEligible, format.aspectRatio == el del proyecto, fps == 30
local-catalog.ts:55   la escena dura entre 30 y 450 cuadros (1 a 15 s)
local-catalog.ts:71   si editableFields incluye "values" NO se ofrece (gráfico de datos; nadie da cifras)
local-catalog.ts:73   el preset debe poder leerse
```

---

## 4. LA PUERTA DE PREPARACIÓN (`readiness.ts`)

Una plantilla cuenta como lista (`renderReadyCount`) solo si cumple **todo** esto:

```
 a  engine, renderer y preset existen, con rutas relativas y sin ".." ni "."
 b  packages/<paquete>/package.json declara "@napi-rs/canvas": "0.1.100"
 c  cada cadena "assets/…" del preset existe en el paquete
 d  sha256(engine) == implementation.engineSHA256
 e  node_modules/@napi-rs/canvas de la versión es exactamente 0.1.100
 f  install-report.json trae ffmpegPath y ese fichero existe
 g  install-report.json trae una prueba de contrato PASADA para el motor de la plantilla
```

Y la regla que lo convierte en frágil (`local-catalog.ts:56`):

```
renderReadyCount === metadataCount   →   si UNA falla, se ofrecen CERO plantillas
```

### Lo que la puerta NO comprueba

```
· NO renderiza cada plantilla. El punto (g) es una prueba POR MOTOR: el instalador
  anterior renderizó P01, P17 y R01 ("representativas, no una revisión visual de las 40",
  dice el propio install-report). Una plantilla nueva que use un motor ya probado hereda
  el "pasa" sin que nadie la haya renderizado.
· NO comprueba que los campos editables estén escritos por el pipeline (§5).
· NO comprueba que los huecos sean rellenables (§6).
· NO mira description ni tags.
```

**Consecuencia:** una plantilla con un preset mal formado, una clave que el motor no espera
o un `assets/` que existe pero no es una imagen válida **pasa la puerta y falla en producción**,
en la escena donde Jev la elija. Por eso hace falta el banco de §10 antes de instalar.

---

## 5. EL CONTRATO DE ESCRITURA — QUÉ ESCRIBE EL PIPELINE Y QUÉ NO

El pipeline escribe **por nombre de clave en la escena del preset**, no por lo que declare
`editableFields` (`demo.ts`, bloque de rótulos y `createTestConfig`):

| clave del preset | quién la escribe | regla |
|---|---|---|
| `title` | narración → `splitTitle` | siempre 2 líneas, ≤55 por línea |
| `labels` (array) | rótulos del director, por posición | los que sobran se **vacían**; tope `maxCharsPerItem` (14 si no dice) |
| `texts` (objeto, R) | rótulos del director, **por orden de clave** | ver abajo |
| `caption` | pie de foto del director (≤70 validado, ≤60 pedido) | si no hay, queda **en blanco** |
| `credit`, `creditUrl` | autor y licencia reales de la imagen externa colocada | si no hay, **en blanco** |
| `accent` | no se toca | color del preset |
| cualquier otra | **nadie** | el texto del preset sobrevive en pantalla |

Dos de estas reglas se descubrieron midiendo, y una plantilla nueva puede repetir el fallo:

**5.1 `credit` NO está declarado en el índice, pero P17 lo dibuja** (`engine.cjs:194`).
El índice de P17 no lista `credit` ni `creditUrl` como editables, y aun así el motor los pinta
si existen. Salía "Agua: Klaus Ohlenschläger · CC BY" en escenas que no usaban esa foto.
Lo arregla el pipeline porque escribe esas claves por nombre. **Una clave de texto nueva que el
pipeline no conozca saldrá con el texto del ejemplo.** Solución: usar solo las seis de la tabla,
o pedir que se añada la clave nueva al pipeline antes.

**5.2 En `texts`, el valor del preset decide qué pasa.** El motor R busca cada cadena que va a
pintar en `texts` y, si es una clave, pinta el valor (`scene.js`, `mappedText`):

```
valor = "ETIQUETA 1"   marcador: se rellena con un rótulo del director, o se vacía si no hay
valor = "≠"  /  "?"    símbolo (sin letras ni cifras): NO se toca            ← arreglado hoy
valor = cualquier otro texto real   si falta rótulo, SOBREVIVE en pantalla
```

Hoy: 24 de las 28 R usan solo marcadores; las otras 4 (R02, R03, R17, R18) mezclan marcadores
con un símbolo.

> **Fallo encontrado y corregido al escribir este informe.** Todas las entradas de `texts` se
> trataban como huecos de texto, así que R03 y R17 pintaban un rótulo («FRICCIÓN») donde iba el
> «≠», y R02 y R18 lo hacían con el «?»; además el símbolo gastaba el primer rótulo. Ahora los
> símbolos se saltan (`rellenarTextosFijos`, `demo.ts`). Verificado con los presets reales y con
> un render de R02/R03/R17/R18: el «≠» y el «?» se ven donde deben.

**Reglas para una plantilla nueva:**

```
· texto visible variable      →  marcador "ETIQUETA n" (R) o labels vacío/de ejemplo (P)
· signo fijo de la plantilla  →  valor sin letras ni cifras ("≠", "?", "→", "+")
· NUNCA una palabra real como valor por defecto en texts: es un texto del ejemplo
· rótulos: la plantilla debe leerse bien con 1 a 5 y con 0
· título: cabe en 2 líneas de ≤55 caracteres; el director lo escribe corto
· sin audio incrustado en el preset (Cipher pone la narración aparte)
```

Metadatos que **no** se dibujan y por tanto no molestan (verificado: ninguno de los 3 motores
los referencia): `topic`, `origin`, `futureVariants`, `fields`, `use`, `short`, `sourceScene`.

**Texto no escrito por nadie = fallo mudo.** El historial del proyecto lo confirma: pie de foto,
crédito y rótulos del preset salían en pantalla en 29 de 49 escenas de un vídeo real antes de
escribirse. No da error; el espectador lee un texto de otro tema.


**5.3 Lo que encontró el validador en las 40 instaladas** (2026-10-18):

```
P35  dibujaba `formula` ("BROWN") y `body` ("Universidad mencionada en el audio") y Cipher no los
     escribía. Confirmado renderizando: un clip sobre placas tectónicas mostraba "BROWN" dos veces.
     CORREGIDO: `limpiarTextoDelEjemplo` (demo.ts) deja `formula` vacía (el motor usa labels[1])
     y pone en `body` el pie del director. Verificado con un render.
P08  dibuja `sourceLabels` ("UNA IDEA", "UN DOCUMENTO", "UNA OPINIÓN"). Es el vocabulario del
     diseño (comparar idea, documento y opinión), así que se deja, pero NO está declarado en
     `fixedElements`; el validador lo marca como error hasta que se declare.
```

---

## 6. LOS HUECOS DE IMAGEN

```
formas de ruta admitidas (fijarEnHueco, demo.ts)
  images[n]       P: scene.images es un ARRAY de CÓDIGOS y la ruta va en config.assets
  supports[n]     P: igual, en la lista de apoyos
  detailImage     P: campo escalar con un código (solo P03 hoy)
  images.clave    R: scene.images es un OBJETO de RUTAS relativas al paquete
```

`fijarEnHueco` **solo escribe donde ya hay algo** (no crea índices ni claves): si el índice
declara un hueco con una forma que el preset no tiene, no se rellena y no da error.

| campo del hueco | qué significa para Cipher |
|---|---|
| `kind: photo` / `image` | acepta cualquier imagen, incluida una foto con fondo. **Preferir estos.** |
| `kind: cutout` | pide PNG con transparencia. Internet casi nunca los da; con foto con fondo se coloca igual (cabe entera con `contain`), pero se ve como foto en marco |
| `fitModes: cover` | llena el cuadro recortando |
| `fitModes: contain` | cabe entera; puede dejar aire |
| `required` | hoy los 59 son `true`; Cipher intenta llenarlos todos |
| `role` | texto para humanos; **Jev no lo ve** (§8) |

**Hueco sin llenar:** se pinta transparente (`_vacio.png`), no con la imagen del ejemplo
(`demo.ts`, neutralización). Por tanto **cada hueco debe tolerar estar vacío**: marco, sombra o
fondo del hueco vacío no deben verse rotos. Compruébalo renderizando sin imágenes.

**Efecto lateral:** el pipeline copia las imágenes externas a `packages/<paquete>/externas/` y
escribe allí `_vacio.png`. El paquete tiene que existir con esa carpeta y ser escribible.

---

## 7. VARIEDAD, JEV Y EL LÍMITE DE ~246

```
jev.ts:64              candidatos 1 a 254 por llamada; más → JEV_INPUT_INVALID (error, no degradación)
local-catalog.ts:118   la lista que se manda = hasta 8 imágenes + TODAS las plantillas elegibles
                       →  máximo 254 − 8 = 246 plantillas cuando hay 8 imágenes coincidentes
```

La lista de candidatos viaja **dos veces** en cada llamada (`state.candidates` y `criteria`) y
Jev devuelve una probabilidad por candidato. Se llama **una vez por escena**: un vídeo de 110
escenas son 110 llamadas con la lista completa.

Con 400-500 plantillas hay que cambiar el código antes. Lo razonable:

```
selección en DOS pasos
  1  se elige FAMILIA (29 hoy) con un candidato por familia
  2  se elige plantilla DENTRO de la familia ganadora (≤ ~30 candidatos)
```

Eso reduce cada llamada de ~246 candidatos a ~30 + ~30. Es trabajo de código, no de
plantillas. **No empezar a pasar de ~200 plantillas sin hacerlo.** El coste real de TypeSafe por
llamada `[SIN VERIFICAR]`: no lo he medido, solo los tokens (~68 por candidato).

**Qué ve Jev de cada plantilla** (`jev.ts:77`):

```
id · kind · description · tags · available · compatible · renderStatus
```

**Nada más.** No ve `motion`, `family`, `constraints`, `role` ni la geometría. Por tanto:

```
description   qué HACE la plantilla y para qué tipo de frase sirve, una frase concreta
              ✔ "Relacionar o comparar dos protagonistas con recortes de presencia similar."
              ✘ "Plantilla de dos imágenes"
tags          palabras que distingan a ESTA de sus vecinas. Hoy las 40 tienen entre 1 y 3
              (R04: ["doble","recorte"]); con 40 plantillas basta, con 400 los tags
              genéricos hacen que Jev elija casi al azar. Hoy no hay dos descripciones
              repetidas (verificado) y hay 29 familias distintas.
```

Se describe por lo que **hace**, no por lo que muestra: es lo que mejor casa con una intención
editorial (medido: 26 de 27 escenas eligieron plantilla con las 40 completas frente a 2 de 27
con una lista filtrada).

**Variedad:** el orquestador ya evita repetir (`historialPlantillas`, últimas 3 y tope de uso),
pero solo funciona si hay alternativas **equivalentes en descripción**. Diez plantillas con la
misma `description` son una sola a ojos de Jev.

---

## 8. ATADO AL NOMBRE DE LA CARPETA — RESUELTO (2026-10-18)

Antes, `readiness.ts` y `demo.ts` reconocían el motor por el nombre de la carpeta
(`engine.includes('r01-r28')`): un paquete con otro nombre se leía como "unknown", no podía pasar
su prueba de contrato y, al ser la puerta todo-o-nada, **se ofrecían cero plantillas**.

Ahora decide `implementation.configContract` ("r-scenes" / "p-scenes") más el nombre del paquete
(`src/main/visuals/contrato-motor.ts`):

```
familiaDeMotor(impl)   'R' | 'P' | null      ← qué campo lee la duración y cómo se escriben los huecos
contratoDeMotor(impl)  "r-scenes:r29-r48"    ← el nombre de la prueba de contrato en install-report.json
```

- Los tres nombres históricos no cambian (`p-scenes:p01-p10`, `p-scenes:p17-p35`,
  `r-scenes:r01-r28`): comprobado con la preparación real, 40/40 sigue listo.
- Un paquete nuevo (`r29-r48`) entra sin tocar código; **su prueba de contrato debe constar en
  `install-report.json`** (ver §9).
- Si el índice no trae `configContract`, se sigue reconociendo por las carpetas históricas.
- `[SIN VERIFICAR]` un motor que no sea de familia P ni R: `createTestConfig` solo conoce esas
  dos. Cualquier otro contrato necesita código.

---

## 9. EL INSTALADOR DE TANDAS — IMPLEMENTADO (2026-10-18)

`scripts/instalar-tanda-plantillas.cjs` (un solo fichero, Node a secas; se regenera con
`node scripts/empaquetar-validador.cjs`). Instala una tanda como una **versión nueva** junto a las
plantillas que ya hay, y la activa:

```
node scripts/instalar-tanda-plantillas.cjs --tanda plantillas/tanda-001       instala y activa
node scripts/instalar-tanda-plantillas.cjs --tanda <tanda> --sin-activar      deja la versión lista, sin activar
node scripts/instalar-tanda-plantillas.cjs --revertir                         devuelve el puntero a la versión anterior
```

Qué hace, en este orden, y por qué:

```
1  VALIDA la tanda (estático + render de 4 casos por plantilla). Con un solo error no toca nada.
2  ARMA la versión nueva en una carpeta de trabajo (.instalando-...), copiando la activa y
   añadiendo la tanda. La activa no se toca; los ids y los paquetes ya instalados no se pisan.
3  PRUEBA CADA CONTRATO desde la carpeta instalada, con el código de producción: un clip por
   paquete (P01, P17, R01, R29), y escribe esas pruebas en install-report.json.
4  RENOMBRA la carpeta de trabajo a templates-<AAAA-MM-DD.n> en un solo paso.
5  CAMBIA el puntero (guardando el anterior) y comprueba con la propia puerta de Cipher que TODAS
   las plantillas quedan listas; si no, devuelve el puntero al instante.
```

- **Las carpetas `externas/` no se arrastran.** El pipeline copia ahí cada imagen externa que coloca
  y nunca las borra: la versión instalada llevaba 741 ficheros de pruebas anteriores (129 MB). La
  versión nueva empieza con ellas vacías y pesa la mitad. *(El pipeline sigue sin limpiarlas: ver §12.)*
- **El puntero conserva sus demás campos** (`resourceCount`, `sha256OfIndex`…); solo cambian
  `templateVersion`, `templatePath` y `activatedAt`.
- **Volver atrás es un comando** y no borra nada: la versión nueva sigue en disco.
- Hay que **cerrar y abrir Cipher** para que lea la versión nueva.

Verificado: 13 tests (`tests/instalar-tanda.cjs`) con una biblioteca sintética y la puerta de
preparación REAL, incluido «si la puerta no queda lista, el puntero vuelve»; un ensayo completo en
una copia; y la instalación real de la tanda 001 → 60/60 plantillas listas.

---

## 10. EL VALIDADOR DE TANDAS — IMPLEMENTADO

`scripts/validar-tanda-plantillas.cjs`: un solo fichero que se ejecuta con Node a secas. Se
regenera con `node scripts/empaquetar-validador.cjs` desde `src/main/visuals/validar-tanda.ts`, y
`tests/validar-tanda.cjs` falla si el empaquetado se queda atrasado respecto al código.

Lleva dentro el código **real** de Cipher (`createTestConfig`, `renderOne`, `fijarEnHueco`): no
es una copia que pueda divergir. Hace dos cosas:

```
ESTÁTICO (segundos)
 · id único (y frente al catálogo instalado), formato 1080×1920 · 30 fps · 9:16
 · engine/renderer/preset existen; sha256 del motor; @napi-rs/canvas 0.1.100 exacto
 · config-marca-blanca.json en paquetes R; todos los assets/ del preset existen
 · texts: marcador "ETIQUETA n" o símbolo, nunca una palabra real
 · texto que el motor dibuja y Cipher no escribe (lee la clave en el código del motor)
 · cada hueco se puede rellenar (con la función real fijarEnHueco), kind y fitModes válidos
 · imágenes del preset sin hueco declarado
 · description repetida, larga, y tags escasos (avisos)

RENDER (con el código de producción), 4 casos por plantilla:
 vacío 3 s · lleno 3 s · lleno 1,33 s · lleno 6 s
 · cuadros exactos (±1 = aviso), 1080×1920 a 30 fps, sin audio
 · hoja de contacto hojas/<ID>.jpg con los cuatro fotogramas
```

**Lo que NO puede detectar** y exige mirar la hoja: una imagen del ejemplo que sigue ahí, un
rótulo que se sale de su caja, un marco roto en el hueco vacío.

Verificado de tres formas: 12 tests con tandas sintéticas rotas a propósito (uno por código de
error); una tanda de ejemplo (R04 copiada como R99 en un paquete `r99-r99`) que pasa estática y
render; y una pasada sobre las 40 instaladas, que encontró el fallo de P35 (§5.3).

---

## 11. QUÉ PEDIR A QUIEN LAS PRODUZCA

Está en `docs/brief-codex-plantillas.md`, autocontenido: contrato, formato de la tanda, ejemplo,
cómo validar y lista de entrega. Se acompaña de `ejemplo-tanda/` y del validador.

---

## 12. LO QUE QUEDA ABIERTO

```
1  El pipeline no limpia `packages/*/externas/`: cada vídeo deja ahí sus imágenes externas y la
   carpeta solo crece. El instalador las deja vacías en cada versión nueva, pero conviene limpiarlas
   al terminar cada pasada.

2  Selección en dos pasos (§7): imprescindible por encima de ~246 plantillas; recomendable
   desde ~150. Es código, no plantillas.

3  Declarar los textos fijos de las 40 instaladas (P08) y enriquecer sus tags (hoy 1–3).

4  Un motor que no sea P ni R (§8): nadie lo ha probado.
```
