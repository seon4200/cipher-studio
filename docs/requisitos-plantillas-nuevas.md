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

## 8. LO QUE HOY ESTÁ ATADO AL NOMBRE DE LA CARPETA

Esto limita dónde se pueden poner las plantillas nuevas:

```
readiness.ts:93     contractFor(): 'p01-p10' | 'p17-p35' | 'r01-r28'  →  cualquier otra cosa = "unknown"
demo.ts:369,478,566 engine.includes('r01-r28')  →  decide si es R o P
```

Si un paquete nuevo está en una carpeta que **no** se llame así:

```
contractFor devuelve "unknown:<ruta>"  →  no hay prueba de contrato posible
→  renderReadyCount ≠ metadataCount  →  se ofrecen CERO plantillas (las 40 de hoy incluidas)
```

Dos caminos:

```
A  meter las plantillas nuevas en un paquete existente (r01-r28 …)
   · funciona sin tocar código
   · pero cambiar scene.js cambia su sha256 → hay que regenerar engineSHA256 de las 28 R
   · y se engorda un solo fichero de motor

B  paquete nuevo + cambio de código mínimo (recomendado)
   · contractFor y demo.ts deciden por implementation.configContract ("r-scenes" / "p-scenes")
     en vez de por el nombre de la carpeta. El índice ya trae ese campo
   · cada paquete nuevo trae su propia prueba de contrato en install-report.json
```

`[SIN VERIFICAR]` si un motor nuevo que no sea de estas dos familias (otro contrato de
configuración) funciona: nadie lo ha probado, y `createTestConfig` solo conoce P y R.

---

## 9. NO EXISTE UN INSTALADOR DE TANDAS

La versión instalada (`2026-10-15`, `cipher-indice-40-plantillas-v1.zip`) la dejó en su sitio un
procedimiento de una fase anterior. **No lo encuentro como herramienta en el repo**: solo está
su resultado, `install-report.json` (143 ficheros, 18 enlaces duros, tres pruebas de contrato).
Cipher **lee** ese informe pero nada en el repo lo **genera**.

Hoy, instalar una tanda sería a mano:

```
 1  copiar templates-<actual>/ a templates-<nueva>/ (o enlazar node_modules)
 2  añadir packages/, presets/ y las entradas al índice
 3  calcular engineSHA256 de cada motor
 4  renderizar al menos un clip por contrato y escribir contractSmokeTests
 5  escribir install-report.json con ffmpegPath y versión de canvas
 6  cambiar el puntero activo
```

Es repetitivo y fácil de equivocar, y el paso 4 es justo el que la puerta no verifica por
plantilla. Por eso conviene construir una herramienta (§10).

---

## 10. LISTA DE COMPROBACIÓN POR PLANTILLA

Lo que un validador debería comprobar solo, y que hoy nadie comprueba:

```
ESTRUCTURA
 [ ] id único; enabled y selectionEligible true; format 1080×1920 · 30 fps · 9:16
 [ ] engine/renderer/preset existen; sha256 del motor coincide
 [ ] package.json con @napi-rs/canvas 0.1.100; todos los "assets/…" del preset existen
 [ ] el preset NO trae audio

CONTRATO DE ESCRITURA (§5)
 [ ] no hay texto visible en claves fuera de title/labels/texts/caption/credit/creditUrl
 [ ] texts: valores = "ETIQUETA n" o un símbolo; ninguna palabra real
 [ ] si editableFields incluye "values": avisar de que no se ofrecerá
 [ ] labels/texts: nº de rótulos coherente con lo declarado; maxCharsPerItem presente

HUECOS (§6)
 [ ] cada imageSlot.path es una de las 4 formas y APUNTA a algo que existe en el preset
 [ ] kind photo/image preferido; cutout solo si es deliberado
 [ ] fitModes declarado

RENDER (lo que la puerta no hace)
 [ ] renderiza a 1,33 s · 3 s · 6 s, y la duración sale exacta
 [ ] renderiza con todos los huecos VACÍOS: sin imagen del ejemplo, sin marcos rotos
 [ ] renderiza con rótulos de 14 y de 24 caracteres: nada se sale de la caja
 [ ] renderiza con rótulos y título vacíos: no queda ninguna palabra del preset
 [ ] el clip tiene vídeo, 30 fps, sin audio

CATÁLOGO (§7)
 [ ] description ≤ ~140 caracteres, dice qué hace; tags ≥ 4 y no solo genéricos
     (las 40 de hoy tienen 1–3: no cumplirían esta regla, y no hace falta tocarlas)
 [ ] ninguna otra plantilla tiene la misma description
```

El banco que ya usé para probar plantillas sueltas
(`banco-plantillas.cjs`, fuera del repo, renderiza con Node a secas sin abrir Electron) es la
base: habría que pasarlo a `scripts/` y hacerlo recorrer una tanda entera.

---

## 11. QUÉ PEDIR A QUIEN LAS PRODUZCA (BRIEF CORTO)

```
· Familia R, salvo que la animación solo se pueda hacer en P (R renderiza 2,5× más rápido)
· Huecos kind photo o image, con fitModes cover o contain; cutout solo si lo aportas tú
· Texto variable solo en title / labels / texts / caption; en texts, valor "ETIQUETA n"
· Signos fijos (≠ ? →) sin letras ni cifras
· Cada hueco debe verse bien vacío
· Cada plantilla con description concreta (qué hace, para qué frase) y ≥ 4 tags distintivos
· Duración de 1 a 15 s sin que se rompa; sin audio
· Entregar en tandas de ~20, con su carpeta de paquete completa y su sha256
```

---

## 12. DECISIONES QUE NECESITO

```
1  ¿Cómo se van a producir? (Codex, a mano, a partir de una referencia o desde cero).
   Cambia qué hay que blindar: si las genera otra IA, el validador de §10 es obligatorio.

2  ¿Construyo ya el instalador/validador de tandas (§9-§10)?
   Es lo que convierte "meter 20 plantillas" en un comando y detecta lo que la puerta no ve.

3  ¿Cambio ya el atado al nombre de carpeta (§8, camino B)? Es un cambio pequeño
   (3 sitios) y abre la puerta a paquetes nuevos sin tocar el motor de las 28 R.

4  La selección en dos pasos (§7) la dejo para cuando haya ~150 plantillas, salvo que quieras
   adelantarla. Antes de ~200 no es necesaria.
```
