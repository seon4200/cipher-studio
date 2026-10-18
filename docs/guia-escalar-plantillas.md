# ESTADO DE CIPHER Y GUÍA PARA ESCALAR EL CATÁLOGO

Fecha: 2026-10-18. Rama `checkpoint/cipher-visuales-start-20261015`.
Verificado sobre tres proyectos reales: 81 s, 4,9 min y 5,9 min.

---

## 1. LO QUE YA PUEDES HACER DESDE LA APP

Todo esto está probado ejecutando el flujo real de Cipher, no un banco de pruebas aparte.

```
subir un vídeo y transcribirlo          Whisper, con tiempos
dirigir el guion                        ChatGPT escribe intención, textos y consultas
elegir plantilla por escena             Jev, entre las 40
elegir imagen por hueco                 Jev, con "ninguna" como respuesta válida
buscar imágenes en internet             Pexels + Pixabay, con puerta de pertinencia
buscar vídeo de stock                   Pixabay + Coverr, aprobación automática
renderizar los clips                    Canvas
mezclar por porcentajes                 70/30, 80/20, 100 % de cualquiera
dejar el resultado en el timeline       versión guardada, revisable y reversible
```

Cifras del último proyecto, 5,9 minutos y 110 escenas:

```
110 de 110 escenas renderizadas
150 clips en el timeline · 351,2 s · montaje completo, 0 cuadros pendientes
74 % stock / 26 % visuales
duración de clip: mínima 1,00 s · mediana 2,27 s · máxima 3,73 s
ninguno por debajo de un segundo
```

Tiempo de una pasada completa sobre 5,9 minutos: **unos 35 minutos**, repartidos en
director 10, render 24, stock y mezcla el resto.

---

## 2. LO QUE QUEDA PENDIENTE

Por orden de lo que más te devolvería:

```
1  CACHÉ ENTRE VÍDEOS          la búsqueda es el 65 % del tiempo y hoy no se
                               reutiliza nada: el segundo vídeo vuelve a buscar
                               "persona escribiendo" desde cero

2  NO RE-RENDERIZAR            reabrir un proyecto lo rehace entero; a 24 min
                               de render por vídeo, eso duele

3  LOS 24 CLIPS CORTOS         un clip de stock que no cubre su escena entera
                               se parte en dos; quedan 24 de 150 bajo 2 s

4  REVISIÓN VISUAL DEL STOCK   `reviewStockVisual` ya existe y mira fotogramas
                               con ChatGPT; hoy se decide solo por etiquetas

5  LOS 11 HUECOS `cutout`      exigen PNG transparente; los bancos dan fotos
                               con fondo

6  EXPORTAR                    nunca lo he probado; el botón está ahí
```

---

## 3. CÓMO ESCALAR A 400-500 PLANTILLAS SIN ROMPER LO QUE FUNCIONA

### 3.1 El mecanismo: versiones que conviven, un puntero que decide

La biblioteca no se sobrescribe. Cada versión vive en su carpeta y un puntero dice cuál
está activa:

```
visuals-library/
  active-resources.json              <- el puntero
  versions/
    templates-2026-10-14.1/          <- la de hoy, 40 plantillas
    templates-2026-11-01.1/          <- la nueva, 400
    resources-2026-10-14.1/
```

El puntero:

```json
{
  "templateVersion": "2026-10-14.1",
  "templatePath": "versions/templates-2026-10-14.1",
  "resourcesVersion": "2026-10-14.1",
  "resourcesPath": "versions/resources-2026-10-14.1"
}
```

**Volver atrás es cambiar dos campos.** La versión vieja sigue en disco intacta, así que
si las 400 nuevas dan problema, se restaura el puntero y Cipher vuelve a las 40 de
siempre sin perder nada.

`demo.ts:53` comprueba que la ruta coincida exactamente con `versions/templates-<versión>`,
así que no se puede apuntar a cualquier sitio.

### 3.2 LA TRAMPA MÁS IMPORTANTE: es todo o nada

```
local-catalog.ts:  readiness.templates.renderReadyCount === readiness.templates.metadataCount
```

**Si UNA sola plantilla de las 400 falla su comprobación, se ofrecen CERO.** Todas las
escenas salen con `NO_TEMPLATE_AVAILABLE` y el vídeo no se monta.

Una plantilla cuenta como lista cuando:

```
· su preset y su renderer existen en las rutas que declara el índice
· el paquete trae su @napi-rs/canvas
· ffmpeg está disponible
· el contrato de su motor pasa
```

**Consecuencia práctica: no instales 400 de golpe.** Sube en tandas de 20 o 50,
comprobando entre tanda y tanda. Una tanda que falla se descarta sin tocar lo bueno.

### 3.3 Lo que cada plantilla debe declarar

```
id                      único en el índice
enabled                 true
selectionEligible       true           <- sin esto Jev no la ve
format.aspectRatio      "9:16"         <- debe coincidir con el del proyecto
format.fps              30             <- no se admite otro
implementation.engine   la familia     <- decide qué campo lee la duración
implementation.preset   ruta relativa, dentro del paquete
implementation.renderer ruta relativa, dentro del paquete
duration.defaultSeconds 3
imageSlots[]            path · role · kind · fitModes
editableFields[]        path · type · maxCharsPerItem
```

### 3.4 Las dos familias leen la duración de sitios distintos

Verificado a 1,33 / 2,4 / 2,73 / 3 y 6 segundos, las cinco exactas:

```
familia P   scenes[0].end        · 12 plantillas hoy · renderiza en ~10 s
familia R   scenes[0].duration   · 28 plantillas hoy · renderiza en ~4 s
```

**La R es dos veces y media más barata de renderizar.** Con 400 plantillas y 110 escenas
por vídeo, esa diferencia son horas al mes. Si encargas plantillas nuevas, que sean de la
familia R salvo que necesites algo que solo la P hace.

El motor de R además normaliza el tiempo (`u = local * originalDuration / q.duration`), así
que escala la animación para que quepa entera en la duración pedida. Por eso soporta de 1 a
15 segundos de verdad.

### 3.5 Los huecos y los rótulos

```
kind: 'photo' o 'image'    acepta cualquier imagen, incluida una foto con fondo
kind: 'cutout'             EXIGE PNG con transparencia; hoy internet no lo cubre
fitModes: 'cover'          llena el cuadro recortando
fitModes: 'contain'        cabe entero, puede dejar aire
```

De los 59 huecos actuales, 11 son `cutout` y no se pueden llenar desde internet. **Si
encargas plantillas nuevas, pide `photo` o `image` salvo que vayas a aportar los recortes
tú.**

Los rótulos ya no se heredan del preset: el director los escribe para cada escena, y lo que
sobra se vacía. Así que una plantilla nueva no arrastrará el tema de su ejemplo de origen.

### 3.6 Lo que NO hay que tocar

```
· los paquetes de la versión activa mientras haya proyectos abiertos con ella
· el sha256 del índice de recursos: se verifica al cargar
· format.fps: el canal entero asume 30
```

### 3.7 Qué te dará ampliar, con los números de hoy

```
hoy        40 plantillas · 29 distintas usadas en un vídeo de 69 escenas
           la más repetida salió 7 veces

con 400    la repetición cae a prácticamente cero en un vídeo de 110 escenas
```

**Y una advertencia sobre el catálogo de IMÁGENES, que es otra cosa.** De 124 huecos, tus
309 imágenes cubrieron 13. Son editoriales de otros temas — democracia, ahorro, economía —
y tus guiones van de disciplina, sistemas y divulgación. Treinta imágenes de tu mundo
rendirían más que trescientas del mundo equivocado, y además recortarían ese 65 % del tiempo
que hoy se va en buscar fuera.

---

## 4. ORDEN SUGERIDO

```
1  sube una tanda de 20 plantillas nuevas y comprueba que el canal sigue montando
2  si pasa, sigue en tandas de 50
3  mientras tanto, el caché: es lo que más tiempo te devuelve
4  cuando tengas 400, mide otra vez la repetición en un vídeo real
```

Empezar a producir con las 40 de hoy es razonable: el canal funciona de punta a punta y
cada tanda nueva entra sin tocar código.
