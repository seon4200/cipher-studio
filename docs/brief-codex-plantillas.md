# BRIEF PARA CODEX — NUEVAS PLANTILLAS DE CIPHER

Este documento es autocontenido: con él, la carpeta `referencia/` y el validador tienes todo lo
necesario. No hace falta leer el código de Cipher y **no debes modificarlo**.

---

## 1. QUÉ ES UNA PLANTILLA Y QUÉ SE TE PIDE

Cipher monta vídeos verticales a partir de un guion hablado. Para cada frase (escena) decide si
muestra material propio, stock o **una plantilla animada**: un clip de **1080×1920, 30 fps, de 1
a 15 segundos**, dibujado con `@napi-rs/canvas` y exportado a MP4 con ffmpeg.

```
el director (una IA) escribe, para cada escena:  título · rótulos · pie de foto
otra IA (Jev) elige la plantilla leyendo SOLO su `description` y sus `tags`
Cipher rellena la plantilla: título, rótulos, imágenes de los huecos, pie, crédito
Cipher renderiza el clip con la duración EXACTA de la frase (1,33 s, 2,7 s, 6 s…)
```

Tu trabajo: **diseñar y entregar plantillas nuevas** que cumplan este contrato, en **tandas de
unas 20**, y comprobarlas con el validador antes de entregarlas. Se busca **variedad de diseño**
(§9), no recolores de las existentes.

### Lo que NO debes tocar
```
· los paquetes existentes (r01-r28, p01-p10, p17-p35) ni ninguna versión instalada
· los ids existentes (P01–P10, P17, P35, R01–R28)
· el código de Cipher ni el validador (si crees que el validador se equivoca, dilo en la entrega)
```

---

## 2. QUÉ ENTREGAR: UNA "TANDA"

Una carpeta con la misma forma que una versión instalada, **solo con lo nuevo**:

```
tanda-001/
  metadata/indice-plantillas.json     { "templates": [ …una entrada por plantilla… ] }
  presets/R29.json  R30.json  …       un preset por plantilla
  packages/r29-r48/                   el paquete con el motor
    package.json                      "@napi-rs/canvas": "0.1.100"   (versión EXACTA, sin ^ ni ~)
    render.cjs                        el exportador (cópialo de r01-r28)
    scene.js                          el motor: aquí viven tus animaciones nuevas
    config-marca-blanca.json          solo la CABECERA: width/height/fps/background/palette. Cipher sustituye
                                      su `scenes` por la escena de la plantilla (déjalo en `[]`)
    fonts/                            Sans.otf · Sans-Bold.otf · Serif-Italic.otf (render.cjs los registra por ese nombre)
    assets/                           imágenes que usan los presets (fondo, ejemplos)
    externas/                         carpeta vacía: Cipher copia aquí las imágenes en tiempo de render
```

- **Familia R** (preferida): duración en `scenes[0].duration`; renderiza ~4 s por clip de 3 s.
  Las de familia P tardan ~10 s: 2,5 veces más caras. Haz R salvo que la animación solo sea
  posible en P.
- **Id nuevo y estable**: continúa desde `R29`. Nombre del paquete `rNN-rMM` (letras, cifras,
  `.`, `_`, `-`). Nunca reutilices un id.
- **Un paquete por tanda** (p. ej. `r29-r48`). **Punto de partida: `ejemplo-tanda/`**, una tanda
  válida de una sola plantilla (R04 copiada como `R99` en el paquete `r99-r99`). Cópiala, cambia
  el nombre del paquete, añade tus animaciones a su `scene.js` y **borra la entrada `R99`**: es solo
  una muestra del formato. El `scene.js` incluido trae las 28 animaciones R actuales como modelo
  de código (cada animación se registra por el id de su escena). No edites los paquetes instalados.
- Cada vez que cambies `scene.js` recalcula `engineSHA256` de **todas** las entradas de ese
  paquete (§3).

---

## 3. LA ENTRADA DEL ÍNDICE

Un objeto por plantilla en `metadata/indice-plantillas.json`. Ejemplo basado en R03 (el real tiene solo 2 tags;
tú pon 4 o más):

```json
{
  "id": "R03",
  "name": "Contraste entre dos fotografías",
  "description": "Contrastar dos conceptos que no deben confundirse.",
  "tags": ["contraste", "comparacion", "dos-conceptos", "no-confundir"],
  "family": "contraste-fotografico",
  "enabled": true,
  "selectionEligible": true,
  "format": { "width": 1080, "height": 1920, "fps": 30, "aspectRatio": "9:16" },
  "duration": { "defaultSeconds": 3, "supportedByFillerSeconds": [1, 15] },
  "implementation": {
    "package": "packages/r01-r28",
    "engine": "packages/r01-r28/scene.js",
    "engineSHA256": "<sha256 del fichero scene.js, 64 hex>",
    "renderer": "packages/r01-r28/render.cjs",
    "preset": "presets/R03.json",
    "configContract": "r-scenes"
  },
  "editableFields": [
    { "path": "title", "type": "string[]", "count": 2, "maxCharsPerItem": 55 },
    { "path": "accent", "type": "hex-color" },
    { "path": "texts.IDEA", "type": "string", "maxChars": 28 }
  ],
  "imageSlots": [
    { "path": "images.bombilla", "kind": "photo", "required": true, "fitModes": ["contain", "cover"],
      "bindingKey": "bombilla", "role": "recurso 1" }
  ],
  "fixedElements": ["Comparación con ≠ por defecto"]
}
```

`engineSHA256` se calcula así (en la carpeta del paquete):

```bash
node -e "console.log(require('crypto').createHash('sha256').update(require('fs').readFileSync('scene.js')).digest('hex'))"
```

`configContract` es `"r-scenes"` (familia R) o `"p-scenes"` (familia P). **Es lo que decide
cómo se trata la plantilla**, no el nombre de la carpeta.

---

## 4. EL PRESET

`presets/<ID>.json`: una escena de ejemplo, en el formato que lee `render.cjs`. Ejemplo (R03):

```json
{
  "schemaVersion": 1, "width": 1080, "height": 1920, "fps": 30,
  "background": "assets/fondo-negro.png",
  "palette": { "blue": "#55b7ff", "orange": "#ff955f", "teal": "#41debc" },
  "scenes": [{
    "id": "R03", "name": "Contraste entre dos fotografías", "family": "contraste-fotografico",
    "duration": 3,
    "title": ["Tu idea principal,", "explicada visualmente."],
    "accent": "#41debc",
    "texts":  { "≠": "≠", "IDEA": "ETIQUETA 2", "HECHO": "ETIQUETA 3" },
    "images": { "bombilla": "assets/H002.png", "jobs": "assets/H068.png" },
    "fit":    { "bombilla": "contain", "jobs": "contain" }
  }]
}
```

Los `assets/…` del preset deben existir en el paquete. El preset **no lleva audio**.

---

## 5. EL CONTRATO DE ESCRITURA — LO MÁS IMPORTANTE

Cipher escribe **por nombre de clave** en `scenes[0]`. Solo conoce estas:

| clave | qué escribe Cipher |
|---|---|
| `title` | la narración, siempre en **2 líneas** (≤55 caracteres cada una) |
| `labels` (array) | rótulos del director por posición; los que sobran se **vacían**; tope = `maxCharsPerItem` (14 si no lo declaras) |
| `texts` (objeto) | rótulos del director **por orden de clave** (hasta 24 caracteres) |
| `caption` | pie de foto del director (≤60); si no hay, **en blanco** |
| `credit`, `creditUrl` | autor y licencia de la imagen externa; si no hay, **en blanco** |
| `accent` | no se toca |

**Cualquier otro texto que el motor dibuje saldrá, siempre, con el valor del ejemplo.** No da
error: el espectador lee un texto de otro tema. Esto ya ocurrió en plantillas anteriores.

### 5.1 Reglas

```
1  Todo texto VARIABLE va en title, labels, texts, caption, credit o creditUrl. Nada más.
2  En `texts`, el valor por defecto es un MARCADOR  "ETIQUETA n"  o un SÍMBOLO sin letras ni cifras
   ("≠", "?", "→"). NUNCA una palabra real: sobreviviría en pantalla.
3  Un símbolo fijo (≠, ?) no se sustituye nunca: Cipher lo respeta.
4  Texto que es parte del DISEÑO y sale igual siempre (un pie fijo, una etiqueta de la propia
   estructura) se declara en `fixedElements`: ["Etiqueta fija: UN DOCUMENTO"]. Úsalo con
   moderación: sale idéntico en todos los vídeos.
5  Los rótulos llegan de 1 a 5 (o ninguno). La plantilla debe verse bien con 0, con 1 y con todos.
6  Un rótulo de 14 caracteres o un `texts` de 24 no debe salirse de su caja ni solaparse.
7  Sin títulos largos: máximo 2 líneas × 55 caracteres; reduce el tamaño de fuente si hace falta.
8  No dibujes datos numéricos inventados (barras, porcentajes): Cipher no ofrece plantillas con
   `values` editable, nadie da cifras.
```

---

## 5B. ASPECTO: FONDO NEGRO Y PALETA (OBLIGATORIO)

Todas las plantillas de Cipher comparten aspecto, y **una tanda que no lo respete se devuelve**. Los
bocetos de la primera tanda (R29–R48) tuvieron que rehacerse por esto: usaban un fondo gris-azulado,
paneles verde oscuro, marrones y papel crema.

```
FONDO     el MISMO fichero que usan todas: assets/fondo-negro.png de r01-r28, sin modificarlo,
          declarado en config-marca-blanca.json como  "background": "assets/fondo-negro.png".
          El validador lo exige (FONDO_AUSENTE / FONDO_DISTINTO).
TÍTULO    centrado: línea 1 blanca en negrita (77 px, y=365) y línea 2 en cursiva serif con el
          color de acento (92 px, y=464), como las demás.
PALETA    negro · blanco #fffefa · azul #55b7ff · naranja #ff955f · turquesa #41debc · amarillo #eebd44
          Tarjetas BLANCAS. Rótulos en píldoras de color con texto oscuro #171d21.
ZONAS     cristal neutro (blanco al 7 %) con el COLOR EN EL CONTORNO. Un relleno translúcido de un
          acento sobre el negro se lee verde oscuro o marrón: no lo uses.
PROHIBIDO verdes apagados, marrones, papel crema, azules grisáceos, degradados de fondo propios.
```

---

## 6. LOS HUECOS DE IMAGEN

Cada imagen que tu motor dibuja **y que debe poder sustituirse** es un hueco y se declara en
`imageSlots`. Formas de `path` admitidas (en la familia R, solo las dos primeras):

```
images.clave      objeto de rutas relativas al paquete  →  "images": { "foto": "assets/h1.png" }
detailImage       campo suelto con una ruta             →  (solo si tu motor lo usa)
images[n]         array (familia P)
supports[n]       array (familia P)
```

- El hueco **debe existir ya en el preset**: Cipher solo escribe donde hay algo, no crea huecos.
- **Toda imagen del preset debe tener su hueco declarado.** Una imagen sin hueco no se puede
  sustituir y saldrá siempre la del ejemplo.
- `kind`: `photo` o `image` para cualquier imagen (incluye fotos con fondo). Usa `cutout` solo si
  el diseño necesita transparencia de verdad: los bancos casi nunca dan PNG recortados.
- `fitModes`: `["cover"]` (llena recortando), `["contain"]` (cabe entera) o ambos.
- `required: true/false`.
- **Cada hueco debe verse bien VACÍO.** Si Cipher no encuentra imagen, pinta el hueco
  transparente (no la del ejemplo): el marco, la sombra y el fondo del hueco vacío no deben
  parecer un error.
- Las imágenes de ejemplo de tus presets son solo para que un humano vea la plantilla; manténlas
  pequeñas y libres de derechos.

---

## 7. DURACIÓN Y TIEMPO

- Cipher pide la duración de la frase: **de 1 a 15 s, casi nunca 3 exactos** (1,33 · 2,4 · 6 …).
- La animación debe **escalarse** a la duración pedida (en R: `u = tiempoLocal * duraciónOriginal / duraciónPedida`
  — mira cómo lo hace `scene.js` de referencia), de modo que **entre y termine entera** tanto a 1,33 s
  como a 6 s, y el clip tenga exactamente `duration × 30` cuadros.
- Sin pista de audio. 1080×1920 a 30 fps. Si la animación es lenta, que se quede quieta al final
  en vez de cortarse.

---

## 8. LO QUE VE JEV: `description` Y `tags`

Jev elige plantilla por escena leyendo **solo** estos dos campos. No ve el nombre, la familia,
el movimiento ni los huecos.

```
description   una frase, ≤140 caracteres, que diga QUÉ HACE la plantilla y PARA QUÉ TIPO DE
              FRASE sirve.   ✔ "Relacionar o comparar dos protagonistas con recortes de presencia similar."
                             ✘ "Plantilla de dos imágenes con animación."
tags          ≥ 4 palabras que distingan ESTA plantilla de las parecidas: función narrativa
              (contraste, secuencia, causa, definición, cronología, pregunta), estructura
              (dos columnas, tarjeta, órbita) y tono. Evita tags genéricos (imagen, texto, animación).
```

No repitas descripciones: para Jev dos plantillas con la misma son una sola.

---

## 9. VARIEDAD: LO QUE YA EXISTE

Hay 29 familias de diseño. **No hagas recolores ni variantes mínimas de estas**; busca
estructuras narrativas y visuales nuevas:

```
causas-convergentes · comparacion-puente · detalle-ampliado · proceso-tres-pasos · sistema-tres-capas
cronologia-tres-hitos · ciclo-cuatro-etapas · seleccion-tres-opciones · comparacion-cuantitativa
reconstruccion-fragmentos · enfoque-protagonista · documento-lectura · retrato-insignia
tarjeta-concepto · contraste-fotografico · doble-recorte · protagonista-tres-etiquetas
jerarquia-planos · protagonista-reloj · foto-principal-apoyo · recorte-estrellas · estado-deseado
recorte-foto-apoyo · foto-horizontal-accion · foto-vertical-recorrido · recorte-orbita · claqueta
rompecabezas · proyector
```

Cada plantilla nueva debe poder describirse con una frase que **no** valga para otra existente.
Las estructuras que más sirven en vídeos divulgativos: definiciones, comparaciones, causas y
consecuencias, secuencias/cronologías, listas, preguntas, citas, un dato destacado (la cifra la
escribe el director como rótulo; la plantilla no la inventa), mapas conceptuales y antes/después.

---

## 10. VALIDAR ANTES DE ENTREGAR

El validador es un solo fichero. No necesita nada más que Node 20+, ffmpeg y la dependencia de
canvas.

**Una vez**, en una carpeta cualquiera (p. ej. `herramientas/`):

```bash
npm init -y
npm install @napi-rs/canvas@0.1.100 --save-exact
```

**Cada vez**, sobre tu tanda:

```bash
node validar-tanda-plantillas.cjs tanda-001 --canvas herramientas/node_modules --catalogo referencia/instalada
```

```
--sin-render     solo las comprobaciones estáticas (segundos)
--solo R29,R30   valida solo esas
--ffmpeg <ruta>  si ffmpeg no está en el PATH
--paralelo 4     renders simultáneos
```

Hace dos cosas:

1. **Comprobaciones estáticas**: estructura, hash del motor, textos que Cipher no escribe, huecos
   que no se pueden rellenar, descripciones repetidas.
2. **Renderiza cada plantilla con el código real de Cipher en 4 casos** (huecos vacíos 3 s ·
   llenos 3 s · llenos 1,33 s · llenos 6 s) y mide cuadros exactos, formato y audio. Deja
   `hojas/<ID>.jpg` con los cuatro fotogramas.

**Resultado:** `informe.md`, `informe.json` y `hojas/`. Código de salida `0` = sin errores.

### 10.1 Códigos de error y cómo arreglarlos

| código | qué pasa | arreglo |
|---|---|---|
| `HASH_MOTOR` | el sha256 declarado no coincide con `scene.js` | recalcúlalo (§3) tras cada cambio |
| `PAQUETE_SIN_CANVAS` | `package.json` sin `"@napi-rs/canvas": "0.1.100"` exacto | sin `^` ni `~` |
| `BASE_R_AUSENTE` | falta `config-marca-blanca.json` en el paquete R | cópialo de `r01-r28` |
| `FONDO_AUSENTE` / `FONDO_DISTINTO` | la base no declara `background` o no es el fondo negro común | copia `assets/fondo-negro.png` de r01-r28 sin tocarlo (§5B) |
| `ASSET_AUSENTE` | el preset usa un `assets/…` que no existe | añádelo o quítalo |
| `CONTRATO_NO_RECONOCIDO` | `configContract` no es `r-scenes`/`p-scenes`, o el paquete tiene un nombre raro | corrige |
| `TEXTS_VALOR_REAL` | un valor de `texts` es una palabra real | marcador `ETIQUETA n` o símbolo |
| `TEXTO_NO_ESCRITO` | el motor dibuja una clave de texto que Cipher no escribe | muévela a `title/labels/texts/caption/credit/creditUrl`, o decláralo en `fixedElements` |
| `HUECO_NO_ESCRIBIBLE` | el hueco declarado no existe en el preset o su forma no es válida | ajusta `path` (§6) |
| `IMAGEN_SIN_HUECO` | el preset trae una imagen sin hueco declarado | decláralo en `imageSlots` o quítala |
| `HUECO_KIND` / `HUECO_FIT` | valores no válidos | `photo`/`image`/`cutout`; `contain`/`cover` |
| `DURACION_INEXACTA` | el clip no tiene `duración × 30` cuadros | revisa el escalado (§7) |
| `FORMATO_VIDEO` / `VIDEO_CON_AUDIO` | no es 1080×1920 a 30 fps, o trae audio | corrige el motor |
| `RENDER_FALLA` | el render lanzó un error | el mensaje trae el detalle |
| `DESCRIPCION_REPETIDA` / `ID_*` | descripción o id ya usados | cámbialos |

Los **avisos** no bloquean pero hay que mirarlos: `TAGS_POCOS`, `DESCRIPCION_LARGA`,
`HUECO_CUTOUT`, `LABELS_SIN_TOPE`, `CLAVE_LEIDA_NO_ESCRITA`, `RENDER_LENTO`.

### 10.2 Las hojas de contacto: míralas

Ninguna medida detecta una imagen del ejemplo que sigue ahí, un rótulo que se sale de su caja o
un marco roto en el hueco vacío. Abre `hojas/<ID>.jpg` de **cada** plantilla y comprueba:

```
· columna "vacío": sin imágenes del ejemplo, sin texto del ejemplo, sin marcos que parezcan un error
· columnas "lleno": rótulos dentro de sus cajas, sin solapes, imágenes bien encuadradas
· las tres duraciones: la animación termina completa en 1,33 s y no se corta en 6 s
```

---

## 11. CHECKLIST DE ENTREGA

```
[ ] el validador termina con código 0 (sin errores) en toda la tanda
[ ] he mirado la hoja de contacto de cada plantilla
[ ] ids nuevos y estables; paquete con nombre rNN-rMM; ningún paquete existente modificado
[ ] cada plantilla se distingue de las existentes y de las otras de la tanda (§9)
[ ] cada description es concreta y cada plantilla tiene ≥ 4 tags distintivos
[ ] no hay audio, ni texto de ejemplo suelto, ni imágenes sin hueco
[ ] tanda de ~20 plantillas (si fallan, se descarta la tanda sin tocar lo bueno)
```

Entrega la carpeta de la tanda **y** la carpeta `validacion-<tanda>/` con `informe.md` y
`hojas/`. Indica en el mensaje qué avisos has decidido aceptar y por qué.

---

## 12. REFERENCIAS INCLUIDAS

```
brief-codex-plantillas.md           este documento
validar-tanda-plantillas.cjs        el validador (un solo fichero)
ejemplo-tanda/                      una tanda VÁLIDA de 1 plantilla para ver el formato y probar el validador:
                                    node validar-tanda-plantillas.cjs ejemplo-tanda --canvas <node_modules>
referencia/presets/                 presets de R03 y R18 (símbolos y `texts`) y P35 (familia P)
referencia/indice-ejemplo.json      sus entradas en el índice
referencia/instalada/metadata/      el índice completo de las 40 plantillas instaladas (para --catalogo)
```
