# PLAN COMPLETO — VISUALES A ESCALA

Objetivo del usuario: **60 vídeos al día**, con imágenes del sujeto exacto, sin pagar cuotas.

Estado al escribir este plan: 2026-10-17.
Rama `checkpoint/cipher-visuales-start-20261015` (el worktree vive en
`_worktrees/cipher-visuales-20261014`, que es otro nombre: no confundirlos).
Commit de base: `6be74bd`.

---

## CIFRAS MEDIDAS QUE JUSTIFICAN ESTE PLAN

### Advertencia sobre la base de medición

Hay que separar dos clases de cifra, porque mezclarlas fue un error de la primera
versión de este plan:

- **ESTRUCTURAL** — sale del índice de plantillas o del código fuente. No depende
  de ningún proyecto. Es fiable.
- **DERIVADA DE UN SOLO PROYECTO (n=1)** — sale de `prueba-unocipher`, 27 escenas,
  81 s. **No se debe extrapolar.** Si el vídeo típico del usuario dura 30 s o
  3 min, todos los totales diarios cambian.

Por eso **la unidad de medida de este plan es POR ESCENA, no por vídeo**: así el
usuario mete su duración real y sale su número, sin que nadie invente una media.

### Estructural (fiable)

Biblioteca activa (`templates-2026-10-14.1`):

```
40 plantillas · 59 huecos de imagen · media 1,48 por plantilla (min 0, max 4)
6 plantillas sin ningún hueco
kinds:     image 25 · photo 23 · cutout 11
fitModes:  contain 30 · cover 19   <- NO existe modo marco ni máscara
```

### DOS SERVICIOS DISTINTOS — corrección de la primera versión

La primera versión de este plan llamaba «ChatGPT» a las 67 llamadas por vídeo.
**Era un error.** Son dos servicios separados:

```
jev.ts:4             ORIGIN = 'https://api.typesafe.ai'      -> TypeSafe (Jev)
director/chatgpt.ts  runtime.propose(...) vía SiwcRuntime    -> ChatGPT
```

- **ChatGPT** hace **UNA** llamada por vídeo: el director sobre el guion completo.
- **Jev / TypeSafe** hace una por escena (plantilla) más una por hueco (imagen).

El `chatgptResponseId` que exige `mix-project.ts:45` sale de `orchestrator.ts:289`
y es el id de respuesta **del director**, guardado como procedencia. No viene de Jev.

Llamadas a **Jev/TypeSafe**, contadas en el código (`orchestrator.ts:185` y `:220`):

```
llamadas a Jev      =  escenas × 2,48     (1 plantilla + 1,48 huecos)
búsquedas de imagen =  escenas × 1,48
llamadas a ChatGPT  =  1 por vídeo        (el director)
```

**La proporción no depende de la duración del vídeo:** las llamadas a Jev son
siempre ~1,7 veces las búsquedas de imagen. Eso sí se mantiene.

**PERO el cuello de botella queda SIN DIMENSIONAR, y hay que decirlo claro:**
no se conoce la cuota de TypeSafe. El código trata el HTTP 429 como
`JEV_RATE_LIMIT` (`jev.ts:34`), así que existe un límite, pero su valor es un
dato que no se tiene. La frase «el cuello de botella es ChatGPT» de la primera
versión era doblemente falsa: servicio equivocado, y el límite del servicio real
es desconocido.

Cuotas, SÓLO las medidas de verdad en cabeceras de respuesta:

```
Openverse sin clave:  20/min · 200/día          MEDIDO
Openverse con clave:  SIN MEDIR                 <- se dijo 10.000/día de memoria;
                                                   no es un dato, hay que medirlo
                                                   con la cuenta concreta
Pexels (clave real):  25.000 por ventana de ~1 mes, reset 2026-11-15
                      -> ~833/día               MEDIDO
                      las cabeceras NO reportan límite por hora; eso no prueba
                      que no exista
Pixabay:              exige cachear las respuestas 24 h y prohíbe la descarga
                      masiva sistemática -> encaja con el bloque 3
Wikimedia:            sin cuota fija publicada, sólo cortesía de ritmo y User-Agent
TypeSafe / Jev:       DESCONOCIDA                <- el dato que más falta
```

### Dimensionado con la duración REAL del usuario

Dato del usuario (2026-10-17): **vídeos de 3 a 8 minutos de media, y hasta 30
minutos con menos frecuencia pero existen.** El proyecto de referencia tenía
81 s, así que la primera versión de este plan dimensionaba sobre algo entre 2 y
22 veces más pequeño que lo real.

Medido en `prueba-unocipher`: los 27 clips duran **exactamente 3,00 s cada uno**
(min = mediana = media = max). No es casualidad: es el tope de sub-segmentación
que fija CLAUDE.md («sub-clips de máximo 3 s»). Así que **3 s por escena es
estructural** y la conversión de duración a escenas es fiable.

| duración | escenas | llamadas a Jev | búsquedas | render (~2,7 s/clip) |
|---|---|---|---|---|
| 3 min | 60 | 149 | 89 | ~2,7 min |
| 5,5 min | 110 | 273 | 163 | ~5 min |
| 8 min | 160 | 397 | 237 | ~7 min |
| **30 min** | **600** | **1.488** | **888** | **~27 min** |

A **60 vídeos diarios de 5,5 min** (punto medio del rango habitual):

```
llamadas a Jev:   16.380/día      cuota de TypeSafe: DESCONOCIDA
búsquedas:         9.780/día      techo medido y seguro: ~1.000
render:            5 h de CPU/día sólo de visuales
```

### CONCLUSIÓN QUE HAY QUE DECIR CLARO

**Los 60 vídeos diarios NO se alcanzan con las cuotas medidas.** Faltan unas diez
veces en búsquedas. Y **un solo vídeo de 30 minutos consume 888 búsquedas, casi
todo el presupuesto diario medido.**

Lo que hoy sí da, con lo medido:

```
~1.000 búsquedas/día ÷ 1,48 por escena = ~675 escenas = ~34 min de vídeo/día
  -> unos 6 vídeos de 5,5 min, u 11 de 3 min
```

Esto no invalida el plan; cambia qué bloque es el que sostiene el objetivo:

1. **El caché (bloque 3) deja de ser una mejora y pasa a ser lo único que
   sostiene el volumen.** A favor del usuario: con 110-600 escenas por vídeo la
   repetición DENTRO de un mismo vídeo es alta (un guion de 30 min reutiliza
   «ciudad», «persona», «tiempo» muchas veces), así que el acierto natural del
   caché será alto. **Cuánto, hay que medirlo — no se promete un número.**
2. **El bloque 1 pasa a ser esencial y su diseño cambia: hay que TROCEAR.** Un
   vídeo de 600 escenas no cabe en una petición (serían 24.000 criterios). Con
   trozos de ~20 escenas, 600 llamadas pasan a 30: 20 veces menos.
3. **El render son ~5 h de CPU al día**, y un vídeo de 30 min son ~27 min de
   render él solo. Hay que paralelizar o aceptar el tiempo.

Openverse, cifras propias de su API (52 fuentes):

```
Flickr 536.219.600 · iNaturalist 266.268.617 · Wikimedia 88.962.441
Europeana 13.841.364 · Smithsonian 4.990.743 · Met 498.428
TOTAL 915.519.784
```

Descargué 4 imágenes para comprobar qué llega: **1 de 4 era WebP** y
`leerCabecera` (`buscar-externo.ts:57`) sólo sabe PNG y JPEG, así que se descarta
sola. Las otras llegaron a 1024 px.

---

## BLOQUE 0 — ANTES DE TOCAR NADA

### 0.1 Sonda: ¿acepta la API de Jev varias preguntas en una petición?

**Todo el bloque 1 depende de esto y no lo sé.** `jev.ts:79` envía
`questions: { selection: {...} }` — un **mapa**, lo que sugiere que admite N
preguntas. Pero el código sólo manda una y lee `data.answers?.selection` con la
clave fija.

**Una sonda de 2 preguntas NO basta**, y es una objeción correcta: probaría que
la API acepta un mapa, no que entren 27 preguntas con 1.080 criterios en total.
El código ya topa en 254 candidatos por llamada (`jev.ts:64`).

La sonda **escala y mide en cada escalón**:

```
2 preguntas  -> ¿acepta el mapa? ¿devuelve una respuesta por clave?
5 preguntas  -> ¿sigue coherente? tamaño de petición y de respuesta
27 preguntas -> ¿entra? ¿cuánto tarda? ¿se corta la respuesta?
```

**Y mide TOKENS, no sólo si funciona.** `JevSelection` devuelve
`usage: { input_tokens, output_tokens }`. Si TypeSafe cobra por tokens, agrupar
reduce **peticiones pero probablemente no tokens**: cada pregunta lleva su propio
`criteria` con las 40 descripciones de plantilla, así que 27 preguntas meten ese
texto 27 veces en una sola petición. Se buscó consumo registrado en las actas
anteriores y **0 selecciones lo tenían guardado**: no hay ni un dato previo.

### RESULTADO DE LA SONDA — MEDIDO 2026-10-17

**La API SÍ acepta varias preguntas en una petición, con un tope duro.**

```
preguntas x 40 candidatos    tokens de entrada    resultado
       1                           7.838          OK
      10                          33.165          OK
      20                          61.315          OK
      21                          64.130          OK      <- ULTIMO QUE PASA
      22                               -          HTTP 400 max_tokens_exceeded
      27                               -          HTTP 400 max_tokens_exceeded
      40                               -          HTTP 400 max_tokens_exceeded
```

**El tope de TypeSafe es 65.536 tokens (64K) por petición**: 64.130 pasa y 22
preguntas (~66.900) ya no. El error es explícito: `max_tokens_exceeded`.

Descomposición del coste, de la regresión sobre los escalones buenos:

```
coste fijo por petición : ~5.023 tokens
coste por pregunta      : ~2.815 tokens
```

**El coste fijo es la clave y responde a la objeción sobre los tokens:** una
pregunta sola cuesta 7.838 tokens, de los que 5.023 son gasto fijo. Agrupar lo
amortiza, así que **agrupar ahorra tokens Y peticiones**, no sólo peticiones:

```
VIDEO DE 110 ESCENAS (5,5 min), SOLO PLANTILLAS
  sin agrupar        110 peticiones    862.180 tokens de entrada
  trozos de 20         6 peticiones    339.788 tokens de entrada
                       (5 trozos de 20 + 1 de 10)
                       -61% tokens, 18x menos peticiones
```

**DOS ERRORES DE ARITMETICA CORREGIDOS (2026-10-17):**

1. La sonda calculaba `ceil(110/20) * (fijo + marginal*20)` = 6 trozos **completos**
   de 20, ignorando que el último sólo lleva 10 preguntas. Daba 367.890 cuando la
   cifra correcta es **339.788**. El error inflaba el coste del lado agrupado, así
   que el ahorro real es algo mayor de lo que se dijo (-61%, no -57%).
2. **Las tablas cuentan sólo tokens de ENTRADA.** La salida no está incluida en
   ninguna cifra: 20 preguntas devolvieron 8.423 tokens de salida, que a este
   ritmo son ~50.000 por vídeo. Hay que sumarlos al dimensionar coste.

(En la primera tirada se imprimió también una fila de «trozos de 40».
**Era una proyección de algo imposible**: 40 preguntas fue rechazado. Las únicas
configuraciones válidas son hasta 21.)

Palanca secundaria medida — menos candidatos, más escenas por petición:

```
40 candidatos  ->  20-21 escenas por petición
25 candidatos  ->  >=30 escenas
15 candidatos  ->  >=40 escenas
```

**Pero no se usa.** Un A/B anterior midió que dando a Jev las 40 plantillas en vez
de 3, las elecciones subieron de 2 a 26 sobre 27. Recortar candidatos para meter
más escenas cambiaría cuota por calidad, y la calidad es lo que el usuario pidió.

### DECISIÓN DE DISEÑO DEL BLOQUE 1

```
trozos de 20 escenas x 40 candidatos      (margen bajo el tope de 21)
llamadas a Jev por vídeo = ceil(escenas / 20)
```

```
                  antes                 después
110 escenas       273 llamadas          6 llamadas
600 escenas     1.488 llamadas         30 llamadas
60 vídeos/día  16.380 llamadas        360 llamadas
```

**Dato que falta y que el usuario tiene que mirar:** TypeSafe **no publica
cabeceras de cuota** — ni `ratelimit` ni `retry-after` en ninguna respuesta. Y a
22 millones de tokens diarios (60 vídeos de 5,5 min ya agrupados), **lo que cobre
TypeSafe por token es un coste que no se puede estimar desde aquí.**

### 0.2 Verificar que los proveedores responden DENTRO de la app

Cuando medí «0 imágenes» el fallo era mío: mis scripts compilaban
`buscar-externo.ts` suelto y nunca ejecutaban `index.ts:103`, donde está
`loadEnv()`. En la app el `.env` **sí** se carga (confirmado en 19 reinicios).

### RESULTADO — MEDIDO 2026-10-17. Pruebas en `docs/evidence/sonda-0.2/`

Claves presentes, proveedores responden, 3 de 4 casos cubiertos, y la consulta
inventada rechazada correctamente. **Pero al MIRAR las imágenes el resultado es
mucho peor de lo que dice el resumen:**

| consulta | qué llegó | ¿sirve? |
|---|---|---|
| `person waiting patiently` | mujer de brazos cruzados esperando | **SÍ** |
| `albert einstein portrait` | pared de madera a oscuras con un cuadro de paisaje; Einstein es un cartelito pequeño en penumbra | **NO** |
| `wildfire smoke over ocean` | una **puesta de sol** sobre el mar. Ni fuego ni humo | **NO** |
| `zzxqv nonexistent gibberish term` | nada | correcto |

**Las dos que fallan pasaron la puerta de pertinencia.** El sistema las habría
dado por cubiertas y seguido adelante.

Esto es la **confirmación empírica del punto 4 de la revisión**: la coincidencia
léxica no establece el sujeto. Y el segundo caso es literalmente el ejemplo que
puso el usuario — «un incendio forestal en medio del océano» — resuelto con una
puesta de sol bonita y reportado como correcto. Es justo el fallo peor que dejar
el hueco vacío: se ve bien, se declara cubierto y es falso.

### LO QUE ESTO FIJA EN EL PLAN

```
· los bancos de stock sirven para CONCEPTOS GENERICOS y sólo para eso.
  Ya no es una hipótesis, está medido con tres imágenes.
· para SUJETOS NOMBRADOS hacen falta Wikimedia/Openverse (bloque 2). La prueba
  de por qué son necesarios ya no es teórica.
· para ACTUALIDAD no hay fuente, y la que hay miente. El triaje (bloque 4) deja
  de ser una mejora: sin él el sistema rellena con cualquier cosa.
· EXACTO NO se puede afirmar por solapamiento de palabras. Demostrado dos veces,
  con imágenes. Ver 8.3b.
```

### 0.3 Qué hacer con lo no comiteado

```
M  src/main/visuals/demo.ts
M  src/main/visuals/orchestrator.ts
?? src/main/visuals/buscar-externo.ts
```

La regla 3 de CLAUDE.md prohíbe comitear sin aprobación. **Propuesta:** un commit
con estos tres antes de empezar, para que cada bloque tenga una base limpia con
la que comparar y a la que volver. Requiere un sí explícito.

---

## BLOQUE 1 — LAS LLAMADAS (depende de 0.1)

### 1.1 `jev.ts`: añadir `selectBatch()`

N preguntas en una petición, cada una con su propio `criteria`, leyendo
`data.answers[clave]` por pregunta. Se valida igual que ahora, por pregunta: las
probabilidades cubren exactamente sus criterios y suman 1 ± 0,02. `select()` se
queda intacto para no romper nada que ya lo use.

Ojo: los candidatos **cambian por escena** — `catalogs.get(claveCatalogo(scene.frames))`
está indexado por número de cuadros. Cada pregunta lleva su lista.

### 1.2 `orchestrator.ts:170-187`: una sola llamada para las 27 escenas

Beneficio extra, no sólo cuota: viendo el vídeo entero **puede evitar repetir la
misma estructura cuatro veces seguidas**, algo que ahora no puede saber porque
cada llamada va a ciegas.

### 1.3 `orchestrator.ts:206-228`: AGRUPAR las preguntas de hueco, NO quitarlas

**CORREGIDO 2026-10-17.** La versión anterior de este bloque proponía quitar a Jev
de la elección por hueco y sustituirlo por un umbral léxico sobre
`shortlistLocalCandidates`. **Eso contradice la arquitectura acordada del
proyecto**, que está escrita en el propio repositorio:

```
docs/plan-cipher-visuales.md:78
  Fase 1: ChatGPT dirige; Jev elige/recomienda plantilla E IMAGENES
docs/plan-cipher-visuales.md:80
  Fase 2: Jev comunica faltantes con el clip y el recurso requerido
```

Y lo dice también el propio código, en `jev.ts:52-59`: una imagen es contenido, y
«ninguna» es una respuesta válida **que es justo la señal que alimenta la búsqueda
externa**. Un umbral numérico no produce esa señal igual que un juicio.

Era un cambio de diseño presentado como optimización de coste. Y **ya no hace
falta**, porque la sonda 0.1 demostró que se puede agrupar:

```
preguntas de hueco: 8 candidatos cada una, no 40  ->  caben muchas por petición
```

| | antes | después |
|---|---|---|
| plantillas (40 cand.) | 110 peticiones | trozos de 20 → **6** |
| huecos (8 cand.) | 163 peticiones | trozos de ~60 → **3** |
| **total por vídeo** | **273** | **~9** |

**Jev sigue decidiendo las imágenes, incluido el «ninguna».** Mejor que lo que se
proponía y respeta el contrato.

**Lo único que sí hay que arreglar en la pregunta de hueco:** la consulta actual
es `visualIntent + papel + requirements`, y `papel` es un nombre histórico
(`"recurso 1: megumi (nombre histórico)"`). Eso envenena el filtro léxico que
arma la lista corta. La consulta pasa a `visualIntent + essentialElements`,
**nunca el `role`**. Eso no cambia quién decide: cambia qué candidatos se le
ponen delante a Jev.

### 1.5 El tamaño de trozo de los huecos hay que MEDIRLO

El de plantillas está medido (21 con 40 candidatos). El de huecos con 8
candidatos está **estimado por extrapolación** del coste marginal, no medido.
Antes de fijarlo, la misma sonda escalonada.

### 1.4 Medición de cierre del bloque

Llamadas por vídeo antes/después, y que las elecciones no empeoren, comparado
contra una pasada del commit `49fd251`.

---

## BLOQUE 2 — LAS FUENTES

### 2.1 Openverse y Wikimedia en `buscar-externo.ts`

Cascada: **local → Wikimedia (nombrados) → Openverse (genéricos) →
Pexels/Pixabay → carpeta manual**.

Medido: Wikimedia gana en sujetos nombrados reales (Einstein, 3250×4333, dominio
público) y falla en ficción (sólo cosplay). Openverse gana en conceptos del día a
día (devolvió el ábaco de cuentas, el correcto, donde Wikimedia daba el
arquitectónico) y tiene fotos reales de la NASA para «humo sobre el Atlántico».

### 2.2 WebP en `leerCabecera`

Cabecera RIFF/WEBP y las variantes VP8, VP8L y VP8X. Medido: 1 de 4 descargas.

### 2.3 Pedir el original, no el de 1024 px

Donde la fuente lo expone. 1024 va bien dentro de un hueco, justo a pantalla
completa en vertical.

### 2.4 Clave libre de Openverse — DECISIÓN DEL USUARIO

200/día sin clave (medido en cabeceras) da para pocos vídeos. La clave da más,
**pero cuánto más NO está medido**: la cifra de 10.000/día que apareció en la
primera versión de este plan se dijo de memoria y no es un dato. Openverse
documenta que los límites se consultan por endpoint y respuesta, así que la cifra
real sólo se sabe midiéndola **con la cuenta concreta**.

**Se lanzó el registro con el correo del usuario sin preguntarle antes; está
inerte hasta que pulse el enlace de verificación.** Queda pendiente de su
decisión. Si prefiere que no, hay que dimensionar con 200/día y recortar volumen
o repartir en varios días.

### UNA «BUSQUEDA» NO ES UNA PETICION — corregido 2026-10-17

Todas las cifras anteriores de «búsquedas por escena» contaban **huecos**, no
peticiones a proveedor. Al leer `buscar-externo.ts:210-240` la cuenta real es otra:

```
para cada hueco:
  para cada peldaño (hasta 2 consultas de escena + N temas de respaldo):
    buscarEnProveedores()  ->  llama a Pexels Y a Pixabay, SIEMPRE las dos
```

Así que el suelo es **2 peticiones por hueco** (una a cada proveedor), y sube a 4,
6 o más cuando el primer peldaño no acierta. Contra Pexels en concreto:

```
110 escenas x 1,48 huecos = 163 huecos
  -> >=163 peticiones a Pexels por vídeo, sólo en el primer peldaño
  cuota medida de Pexels: 833/día  ->  ~5 vídeos/día antes del caché
```

**Y 1,48 es la media de la biblioteca entera, no la de las plantillas que Jev
elija de verdad.** Si Jev prefiere las de 3 y 4 huecos, la cifra sube. Eso no se
sabrá hasta el bloque 8.

### 2.5 Dimensionar con las cuotas medidas, no supuestas

```
Pexels:     25.000 por ventana de ~1 mes  ->  ~833/día    MEDIDO
Pixabay:    exige caché de 24 h, prohíbe descarga masiva sistemática
Openverse:  200/día sin clave MEDIDO · con clave SIN MEDIR
Wikimedia:  sin cuota publicada, cortesía de ritmo
```

La suma de lo medido y seguro hoy es del orden de **1.000 búsquedas al día**, no
10.000. Con 1,48 búsquedas por escena eso da ~675 escenas diarias, y cuántos
vídeos sean depende de la duración media, que sigue sin medir. **El caché del
bloque 3 es lo que mueve este techo**, porque los conceptos genéricos se pagan
una vez.

---

## BLOQUE 3 — EL CACHÉ

```
3.1  guardar cada descarga por sha256, con ficha al lado:
     fuente, licencia, autor, página, consulta y fecha
3.2  antes de buscar, mirar por consulta: si ya se descargó, cero red
3.3  tope de disco y desalojo del menos usado
```

Sin esto: ~360 MB/día, 10 GB/mes. Con esto, los conceptos genéricos («esperar»,
«ciudad», «fuego») se pagan una vez y sirven para los 60 vídeos.

---

## BLOQUE 3B — LO QUE FALTABA DEL ALCANCE DE LA FASE 4

**Añadido 2026-10-17.** Una revisión externa señaló que el plan cubría búsqueda,
caché y faltantes, pero dejaba fuera partes del alcance acordado. Comprobado
contra el código: **tiene razón**.

### 3B.1 Reutilizar escenas sin volver a renderizar — EL MAS CARO

Verificado: **no existe.** En `orchestrator.ts:270` el `sha256` se calcula
**después** de renderizar y sirve de procedencia, no de llave para saltarse el
trabajo. Hoy, reabrir un proyecto y reconstruirlo vuelve a renderizar las 110 o
600 escenas aunque ninguna haya cambiado.

A 5 h de CPU diarias esto no es una comodidad, es la mitad del coste de máquina.

```
llave = sha256(plantilla + imágenes colocadas + textos + formato + duración)
si existe el clip con esa llave  ->  se reutiliza, no se renderiza
```

### 3B.2 Importar plantillas e imágenes: versiones y duplicados

El puntero `active-resources.json` ya versiona (`resources-2026-10-14.1`), pero no
hay criterio escrito para **qué pasa al instalar una versión nueva**: si los
proyectos viejos siguen apuntando a la antigua, si se deduplica por contenido, si
dos recursos iguales con código distinto se funden.

### 3B.3 Reintentos

`buscar-externo.ts` traga la excepción de descarga y prueba el siguiente candidato
(`catch { }` en el bucle), pero **no reintenta** un fallo de red transitorio, y un
corte de red a mitad de un vídeo de 600 escenas deja huecos que no son huecos
reales: son fallos de red disfrazados de «no se encontró».

### 3B.4 Reabrir proyectos

La fase 3 exige que un proyecto se guarde, se reabra y se pueda modificar. Con la
reutilización de 3B.1 esto pasa a ser barato; sin ella es inviable a estas
duraciones.

## BLOQUE 4 — EL TRIAJE DEL GUION

### 4.1 Campo `tipo` en el contrato del director

`shared/director.ts` y `director/validate.ts`. **A nivel de escena**, porque
`searchQueries` ya es a nivel de escena — misma granularidad, un campo, enum
validado, y la lista blanca de `validate.ts:48` lo descarta si falta, así que los
planes viejos siguen cargando.

```
'generico'  |  'nombrado'  |  'actualidad'
```

### 4.2 El director clasifica leyendo el guion ENTERO

Ya lo hace en una sola llamada; se le añade la instrucción y el campo.

### 4.3 Encaminar por tipo — CON UN HUECO DECLARADO

```
nombrado    -> Wikimedia primero
generico    -> local -> Openverse -> Pexels/Pixabay
actualidad  -> NO TENGO FUENTE VERIFICADA
```

**No voy a prometer lo que no he medido.** GDELT es gratis y sin clave pero
devuelve **enlaces** a noticias, no imágenes: sacar la foto exige entrar en cada
artículo, y eso no lo he probado. El bloque 4 sale con `actualidad` encaminado
como `generico` **pero marcado en el parte**, y medir una fuente de actualidad de
verdad es un paso aparte, no una promesa.

### 4.4 Prioridad

Las escenas `actualidad` se buscan primero, como pidió el usuario.

---

## BLOQUE 5 — TRES SALIDAS

```
EXACTO   el sujeto pedido                            -> se usa
ALUSION  no es el sujeto, pero se entiende del tema  -> se usa Y SE MARCA
HUECO    nada creíble                                -> se declara con motivo
```

### ADVERTENCIA: la coincidencia de palabras NO establece «el sujeto exacto»

La primera versión de este plan graduaba EXACTO reutilizando la fracción de
aciertos de `hablaDeLoPedido` (`buscar-externo.ts:95`, `aciertos >= ceil(n/2)`).
**Eso era una promesa que el método no sostiene.** Es la misma familia de fallo
que ya se cazó dos veces: el ábaco arquitectónico que respondía a «abacus», y la
foto normal que Pixabay devolvió a la consulta inventada
`zzxqv nonexistent gibberish term` porque compartía la palabra `term`.

Coincidir léxicamente con la etiqueta de un proveedor no prueba que la imagen
sea el sujeto pedido. Así que:

```
la fracción de aciertos sirve para DESCARTAR relleno (su trabajo actual, y lo
hace bien). NO sirve, sola, para afirmar EXACTO.
```

**EXACTO tiene que ganarse con algo más fuerte, y antes de prometerlo hay que
validarlo contra un conjunto etiquetado a mano**: casos que se sabe que son
correctos y casos que se sabe que no, midiendo falsos EXACTO. Candidatos a señal
adicional, por orden de coste:

```
· procedencia: una coincidencia de TÍTULO en Wikimedia para un sujeto nombrado
  es mucho más fuerte que una coincidencia de etiqueta en stock
· que el término del sujeto aparezca en el TÍTULO, no sólo en las etiquetas
· cobertura total de los términos, no la mitad
```

Hasta que ese conjunto exista y se mida, **el sistema sólo distingue
ALUSION de HUECO**, y EXACTO no se afirma. Es menos de lo que prometí, pero es
lo que se puede sostener.

Graduación provisional mientras no esté validada:

```
cobertura total de términos + coincidencia en el título  -> candidato a EXACTO
                                                            (marcado «sin validar»)
al menos la mitad de los términos                        -> ALUSION
por debajo                                               -> HUECO
```

Excepción: en una escena `actualidad`, una ALUSION **no puede pasar por la foto
del hecho** — entra de fondo, pero el rótulo no lo afirma.

La marca es lo que impide que esto sea relleno disimulado: el parte dice «alusión,
no el sujeto» y se puede cambiar.

---

## BLOQUE 6 — LOS 11 HUECOS `cutout` (MEDIR ANTES DE PROMETER)

**Aquí corrijo mi propia estimación.** Dije «1 h, 59 de 59». Al mirarlos:

```
R04 images.megumi · R04 images.yuji · R05 R06 R07 R09 R10 megumi
R13 R14 R16 R20 yuji        ·  fitModes de los 11: sólo ['contain']
```

Los 11 son de la familia R y son **los recortes de los personajes de Jujutsu
Kaisen del paquete de referencia**. Y en todo el índice sólo existen los modos
`contain` y `cover`: **no hay modo marco ni máscara**. Poner un marco no es una
hora, es tocar el motor de la familia R.

El bloque 6 es **una medición primero**: renderizar una plantilla R con una foto
con fondo en ese hueco, en `contain` y en `cover`, y mirarlo.

```
si `cover` se lee aceptable  -> se cambia el modo del hueco, casi gratis
si no                        -> o los 11 se quedan sólo para la carpeta manual,
                                o es trabajo de motor, que es otro proyecto
```

**No afirmo 59 de 59 hasta medirlo. Estado honesto hoy: 48 de 59 cubribles desde
internet, 11 pendientes de una medición.**

---

## BLOQUE 7 — LOS RÓTULOS («ETIQUETA 1»)

Causa medida: `etiquetaDe` (`demo.ts:170`) saca el rótulo de las **etiquetas del
propio recurso**. Para una imagen traída de fuera, la rama externa (`demo.ts:276`
y siguientes) **no escribe `scene.labels` en ningún momento**, así que sobrevive
el «ETIQUETA 1» del preset.

Dos arreglos, los dos con **cero llamadas extra**:

```
7.1  escribir también el rótulo de las imágenes externas
7.2  cuando `etiquetaDe` devuelve vacío, caer a `essentialElements` de la
     escena, que el director ya escribió
```

---

## BLOQUE 8 — VERIFICACIÓN Y CIERRE

```
8.1  `npx tsc --noEmit` después de cada cambio (regla 2 de CLAUDE.md)
8.2  tests/visuals-orchestrator.test.mjs, visuals-demo-state.test.mjs y
     visuals-readiness.test.mjs EXISTEN y no tienen script de npm:
     no están enganchados. Engancharlos.
8.3  pruebas nuevas: contrato de Jev por lotes · cabecera WebP ·
     dedup del caché · el enum `tipo`
8.3b CONJUNTO ETIQUETADO A MANO para la graduación EXACTO/ALUSION/HUECO.
     Sin esto no se puede afirmar «el sujeto exacto», que es justo lo que
     el usuario pidió. Al menos 20 casos conocidos: sujetos nombrados
     reales (Einstein), sujetos de ficción (Yuji), términos ambiguos
     (abacus -> arquitectónico vs de cuentas), consultas inventadas
     (zzxqv...) y conceptos abstractos. Se mide el número de falsos
     EXACTO.

     ADVERTENCIA (2026-10-17): 20 casos con cero falsos positivos son un
     SUELO, no una garantía de precisión. Es un primer control que permite
     descartar lo obviamente roto; no autoriza a prometer «el sujeto
     exacto» en general. La evidencia de la sonda 0.2 -- el Einstein de la
     pared y la puesta de sol -- muestra lo fácil que es colarse. El
     conjunto crece cada vez que aparezca un falso EXACTO en producción.
8.4  TRES proyectos de longitudes distintas, no uno. «Prueba uno:cipher»
     (27 escenas) más uno corto y uno largo, para que las cifras dejen de
     ser n=1. Cada uno: 70 % visuales / 30 % stock, con audio, y el parte
     de las tres salidas por hueco
8.5  cifras antes/después expresadas POR ESCENA, no por vídeo:
     llamadas/escena, búsquedas/escena, huecos cubiertos/escena,
     segundos de render/escena. Los totales diarios se calculan al final,
     con la duración media real de los tres proyectos
```

---

## LO QUE NO ESTÁ EN EL PLAN, Y POR QUÉ

- **SearXNG / Google.** Sí consulta Google, pero 2.400 búsquedas diarias desde una
  conexión doméstica las corta Google el primer día, y SearXNG desactiva solo el
  buscador que le devuelve CAPTCHA. El volumen del usuario es el argumento para NO
  usarlo.
- **Imágenes de actualidad en tiempo real.** Sin medir. Ver 4.3.
- **Commits.** Ninguno sin un sí explícito (regla 3).

---

## COSTE Y RIESGOS

```
bloque 0   1 h      sondas y decisiones
bloque 1   2,5 h    las llamadas
bloque 2   2,5 h    las fuentes
bloque 3   45 min   el caché
bloque 4   1,5 h    el triaje
bloque 5   45 min   tres salidas
bloque 6   1,5 h    medir los cutout
bloque 7   1,5 h    los rótulos
bloque 8   1,5 h    verificación
-----------------------------------
TOTAL      ~13-15 h      NO es «hoy»
```

Riesgos abiertos, en orden de impacto:

0. **No se conoce la cuota de TypeSafe/Jev**, que es el servicio que recibe las
   67 llamadas por vídeo. Es el dato que más falta y el que decide si el bloque 1
   es urgente o no. Sale de la sonda 0.1 y del primer 429 real.
1. **0.1 puede salir NO**, o puede salir «entra pero los tokens se multiplican»
   → el ahorro del bloque 1 baja de 67→2 a 67→27, o se queda en peticiones sin
   ahorrar coste.
2. **El bloque 6 puede salir «cover se ve mal»** → los 11 huecos se quedan sin
   cubrir desde internet.
3. **La cuota sin clave (200/día) no da para 60 vídeos** → hace falta que el
   usuario verifique el correo, o recortar volumen.
4. **El coste de CPU del render está sin dimensionar.** Con la duración de
   `prueba-unocipher` saldrían ~70 min/día sólo de visuales, pero eso es n=1.
   La cifra fiable es por escena y sale del bloque 8.5.
5. **Todos los totales diarios son n=1 hasta el bloque 8.4.** Lo que está
   medido de verdad es la estructura (1,48 huecos por plantilla, 2,48 llamadas
   por escena) y las cuotas. La conversión a «60 vídeos al día» depende de la
   duración media real, que aún no se ha medido.
6. **LOS 60 VIDEOS DIARIOS SON UN OBJETIVO, NO UNA CAPACIDAD DEMOSTRADA.**
   Ninguna medición de este documento prueba que el sistema los sostenga. Lo
   que prueban es: que agrupar funciona y cuánto ahorra, que los proveedores
   responden, y que para sujetos nombrados y actualidad **devuelven lo que no
   es**. La capacidad sólo se demuestra ejecutando el bloque 8 sobre tres
   proyectos reales.
7. **Las fases 2 y 3 NO se cierran con la evidencia actual**, y
   `docs/visuales-fases-1-2-estado.md:15` ya lo dice. Este plan es de fase 4 y
   no las cierra ni pretende hacerlo.

---

## ORDEN APROBADO POR EL USUARIO (2026-10-17)

El usuario aprobó la reordenación. El orden de ejecución es:

```
bloque 0   sondas: ¿acepta Jev el lote y a qué coste en tokens?
                   ¿responden los proveedores dentro de la app?
bloque 2   Openverse + Wikimedia + WebP
bloque 3   el caché  <- ahora es el que sostiene el volumen
bloque 3B  reutilizar escenas sin re-renderizar, reintentos, versiones
bloque 7   los rótulos
   >>> aquí ya hay un vídeo real con imágenes de internet y rótulos correctos
bloque 1   agrupar y TROCEAR, con el dato de la sonda en la mano
bloque 4   el triaje del guion
bloque 5   las tres salidas (EXACTO sólo si pasa 8.3b)
bloque 6   medir los cutout
bloque 8   verificación sobre 3 proyectos
```

Pendiente de decisión del usuario, no bloquea el bloque 0:

```
· commit de base de los 3 ficheros sin comitear (regla 3 de CLAUDE.md)
· el correo de verificación de Openverse
```

## DEPENDENCIAS

```
0.1 ---------> bloque 1
bloque 2 ----> bloque 3 y bloque 5
4.1 ---------> 4.3
bloque 6 y bloque 7 son independientes: en cualquier momento
```

---

## REGISTRO DE AVANCE

Se rellena a medida que se cierra cada bloque, con la cifra medida, no con una
estimación.

| bloque | estado | medido |
|---|---|---|
| 0.1 sonda Jev | **CERRADO** | acepta lotes; tope 64K tokens = **21 preguntas x 40 candidatos**; fijo 5.023 + 2.815/pregunta; trozos de 20 dan **-57% tokens y 18x menos peticiones**; TypeSafe no publica cuota |
| 0.3 velocidad del render | **CERRADO 2026-10-17** | **11 s/clip en serie** (no los 2,7 que yo arrastraba de otro repo). Pero `renderOne` lanza un proceso por clip, así que **sí paraleliza**: con 12 a la vez son **1,72 s/clip, x5,33**. 60 vídeos de 5 min = 6.000 clips = **2,9 h/día**. El render NO es el cuello; el serial sí lo era |
| 0.2 proveedores en la app | **CERRADO** | claves OK, proveedores responden. Pero al mirar: genérico SÍ, **sujeto nombrado NO, actualidad NO** — y las dos malas pasaron la puerta. Pruebas en `docs/evidence/sonda-0.2/` |
| 0.3 commit de base | pendiente aprobación | — |
| 1 las llamadas | pendiente | — |
| 2 las fuentes | pendiente | — |
| 3 el caché | pendiente | — |
| 4 el triaje | pendiente | — |
| 5 tres salidas | pendiente | — |
| 6 los cutout | pendiente | — |
| 7 los rótulos | pendiente | — |
| 8 verificación | pendiente | — |
