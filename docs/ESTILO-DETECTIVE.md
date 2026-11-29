# Estilo Detective

Un estilo nuevo de **Crear IA** (14-11-2026). El vídeo sale horizontal y entero: tablero de corcho con fotos clavadas, hilo rojo y notas a mano, transiciones de cámara, imágenes verificadas y sonidos. Lo único que se hace a mano es elegir el guion.

## Qué decidió John

- Vive **solo en Crear IA**, como un tipo de vídeo más: Normal · Vídeos cortos · 🕵️ Detective.
- Se hace desde un **vídeo** (enlace o de tu PC: se descarga, se transcribe y se reescribe) o desde un **guion propio**.
- Con Detective quedan **congelados**: Tendencias, Idea, Vídeos cortos, las barras de la mezcla, el estilo de Visuales, las transiciones y el formato (siempre 16:9).
- Siguen activos: duración, estilo narrativo, investigación y voz.

## Cómo funciona

El encadenado es el de siempre hasta la voz. Después, en vez del montaje de mezcla, va el paso **Detective**:

1. `src/renderer/src/main.tsx` (paso `detective`) manda la voz, sus palabras con tiempo y el guion elegido. Las palabras son las de la transcripción que Whisper hizo al generar la voz: no se transcribe otra vez.
2. `src/main/visuals/detective.ts` deja eso en `<proyecto>/detective/` y lanza `python -u detective/crear.py`.
3. `detective/crear.py` hace en fila:
   1. **Contexto**: DeepSeek lee el guion y dice de quién trata (protagonista, empresa, foto del caso). Si el nombre no está en el guion, no hay protagonista.
   2. **Director** (`director_auto.py`): parte el guion en escenas de 2-7 s y DeepSeek elige receta, palabras y búsquedas; el código valida.
   3. **Búsqueda** (`buscar.py`): Pexels y Serper, recortes con `rembg` y el verificador de DeepSeek.
   4. **Dibujo** (`motor.py`): cada escena por capas en su `.mp4`, con varios procesos a la vez.
   5. **Sonidos** (`sonidos_reglas.py --solo-audio`): `mezcla.m4a` con la voz, los efectos y la cama.
4. Al timeline van **un clip por escena** (se pueden borrar o mover) y un audio **«Voz + sonidos (Detective)»**.

Cancelar mata el proceso entero. Los avisos del final dicen cuántas imágenes faltaron y qué fotos son de prensa.

## Reglas que ya trae (salieron de los vídeos de prueba del 13 y 14-11)

- **Protagonista**: hasta la primera escena de delitos ajenos (guerras, tráfico, pedofilia), toda escena que habla de él lo muestra a él o a su empresa. Lo que lleva su nombre se busca en Serper, porque Pexels no tiene personas reales ni marcas.
- **Acusaciones**: en escenas de delitos ajenos no sale ninguna cara concreta que la voz no acuse por su nombre.
- **Personas reales**: nunca con reserva (nota < 7), nunca en una rejilla y con 8 candidatas.
- **Repetidas**: la misma foto no sale dos veces; se compara la imagen, no solo la dirección.
- **Corcho**: el texto suelto va en tira de papel; la primera foto entra al empezar y entre fotos no pasa más de 1 s.
- **Sonido**: cada efecto se mide por su parte más fuerte contra la voz que pisa (−11 / −15 / −19 dB), con tope de +12 dB.

## Lo que viaja con el código

`detective/` lleva los scripts, las tipografías (`fuentes/`), la textura del corcho (`pieles/`) y los 63 sonidos que usan las reglas más las 5 camas (`sonidos/`, 49 MB). Las claves salen del `.env` de CIPHER. Hace falta Python con `numpy`, `Pillow` y `rembg`, y `ffmpeg`, como para las pegatinas.

## Medido (14-11-2026, audio del CEO, 2 min 3 s)

- De punta a punta, fuera de CIPHER: unos 20 minutos. La búsqueda verificada es la mayor parte.
- 25 escenas que suman 123,53 s, lo mismo que la voz. 43 de 47 imágenes encontradas.
- El protagonista o su empresa salen en 11 de 25 escenas; el contexto lo sacó DeepSeek del guion, sin nada a mano.

## Vertical (18-11-2026)

`--formato=vertical` en `crear.py`, `director_auto.py`, `buscar.py` y `motor.py` dibuja en 1080×1920. Las posiciones de cada receta están en la tabla `_HOR` / `_VER` de `director_auto.py` (la horizontal son los números de siempre: el JSON sale igual que antes). Se compone centrado en x = 497 y dentro de y 170-1500, fuera de lo que tapa TikTok/Reels. Las líneas se parten a 16 letras, un rótulo que no cabe se encoge (`ANCHO_TEXTO`), la cadena baja en zigzag y Pexels da primero vídeo de pie. `revisar_vertical.py <proyecto> [NOMBRE]` hace una hoja con un fotograma por escena y las bandas de la app en rojo.

Probado con el audio del CEO: 25 escenas, 123,53 s, 37 de 40 piezas.

## Detective en Motion (18-11-2026)

Un cuarto estilo de Motion: Automático · Mapa · Objetos · **Detective**, en el editor y en Crear IA. Vale en vertical y en horizontal.

- `src/main/visuals/motion-mapa.ts` (`prepararMotionConEstilo`) lanza `prepararMotionDetective` (`detective.ts`), que ejecuta `detective/motion_detective.py` con el acta del director y el `project-state.json`.
- `motion_detective.py` usa el texto, el titular, los rótulos y las fotos que CIPHER ya verificó (`scenes/<id>.json` junto al acta, y las imágenes externas de la escena). Elige receta por reglas (año → año; «N días» → calendario; cifra en la voz → contador, o montón si es dinero; pregunta → pregunta; con foto, la receta menos usada del vídeo: ver «Planos nuevos») y dibuja cada escena suelta con sus fotogramas exactos. No busca ni pregunta a la IA: no cuesta dinero.
- **Regla (hasta el 18-11):** una escena sin ninguna foto no se ofrecía. Desde el 19-11 el estilo Detective dibuja todas: ver «Detective separado».
- Deja `<proyecto>/motion/detective/` y escribe `motion/manifiesto.json` como el mapa.

Probado fuera de la app con un acta real de 47 escenas (vertical): 26 clips con foto, en 46 s.

## Sonidos en cualquier vídeo (18-11-2026)

John: «los sonidos deben estar en todo, normal, como los subtítulos». Casilla **«Sonidos al exportar»** en la pista de música (a2), encendida por defecto (se recuerda en `cipher:sonidos-export`).

- El export (`index.ts`, `export-video`) llama a `ponerSonidos` (`src/main/sonidos-export.ts`) después de pegar los clips y antes de la música y los subtítulos, para medir cada sonido contra la voz limpia. Si falla, el vídeo sale igual, sin sonidos.
- `detective/sonidos_timeline.py` recibe los clips que se exportan (`<proyecto>/sonidos/estado-export.json`) y pone: golpe de arranque y cierre; barrido en los cambios con transición y corte flojo en los demás; un toque al entrar cada plantilla de Visuales; y en las escenas Detective de Motion, sus sonidos propios (lee `motion/detective/escenas-MOTION.json`). Mismas cifras que el Detective (−11 / −15 / −19 dB bajo la voz, tope +12 dB).
- Debajo, una cama (`cama-misterio`) que baja con la voz. Con música en a2 no hay cama.
- Sobre un vídeo ya exportado el audio se alarga con silencio: con `-shortest` a secas se perdían 3 fotogramas.

Medido con dos vídeos reales («gg» 85 s: 58 sonidos; «fff» 106 s: 84): el volumen total sube 0,5 LU y la pasada tarda unos 4 s.

## Búsqueda en paralelo (18-11-2026)

Un vídeo de 2 minutos tardaba 18, y 11 se iban en buscar. `buscar.py` busca ahora 6 piezas a la vez (`--hilos=`) y un vídeo de Pexels se verifica por su miniatura **antes** de bajarlo. La búsqueda pasó de 660 s a 84 s y el vídeo entero a 3 min 55 s.

## Planos nuevos (19-11-2026)

Quince recetas más (P01-P15). Salen de tres vídeos de referencia que pasó John, mirados para sacar reglas escritas y no para copiar: están en `docs/DETECTIVE-REGLAS-PLANOS.md`. Las capas se dibujan en `detective/planos.py`, que se engancha al motor con `planos.registrar`. Las recetas de antes no cambian: con `--reusar`, el JSON del director sale idéntico.

| | Receta | Qué dibuja | Qué exige |
|---|---|---|---|
| P01 | familia | una foto grande en el centro y las demás alrededor, unidas por hilo | 3 a 5 fotos |
| P02 | ficha | foto clavada, apellido en banda roja y cargo a máquina | 1 foto y `cargo` |
| P03 | contrato | una hoja con un sello encima | `sello` |
| P04 | mensaje | tarjeta oscura con lo que alguien escribió | lo escrito en `lineas` |
| P05 | escalera | peldaños que suben | 2 `marcas` |
| P06 | calendario | días que se tachan | `cifra` de 2 a 31 días |
| P07 | carpeta | carpeta de expediente con el asunto rodeado en rojo | `sello` |
| P08 | cierre | el tablero entero de lejos y una ficha con «?» | solo en la última escena |
| P09 | hoja | título de bloque en grande, con su foto | 1 foto; sin ella pasa a tarjeta |
| P10 | registro | ficha de registro con sus líneas | 2 a 4 `campos` |
| P11 | casillas | casillas que se van marcando | 2 a 4 `campos` |
| P12 | sello | sello de tinta que cae sobre la imagen | `sello` y `fondo` |
| P13 | tele | la imagen dentro de una pantalla | `fondo` |
| P14 | cita | papel con comillas | la cita en `lineas` |
| P15 | montón | billetes que crecen mientras sube la cifra | `cifra` de dinero |

Piel nueva **expediente** (mesa de madera y hoja cuadriculada) con tres hojas más: `expediente-azul`, `expediente-carton` y `expediente-mostaza`.

Reglas que salieron de las pruebas:

- **Una escena no se queda vacía.** Si se le caen todas las imágenes y solo le quedan el fondo y el rótulo, pasa a ser una frase grande sobre fondo oscuro (`quitar_faltantes`, en `motor.py`). Lo que acompaña a una foto, como el cargo de una ficha, se va con ella.
- **El sello, entero o nada.** Sus palabras tienen que estar todas en la voz; si no, se usa la palabra clave. «SIN» o «PRESIDENTES Y» no son un sello.
- **Sobre hoja clara**, el texto suelto va en caja negra y el contador en rojo oscuro: el blanco y el amarillo no se leían.
- **Sonidos**: cada pieza nueva suena con una regla que ya existía (el sello con un golpe seco, las casillas con una marca por casilla, el calendario con un toque por día). Está en `sonidos_reglas.py`.

En **Motion**, `motion_detective.py` reparte los planos. Con foto elige la receta que menos se ha usado en ese vídeo entre nueve: tablero (pesa el triple, porque es la seña del estilo), familia, frase, tele, rótulo, hoja, pincelada, sello y registro. «N días» va a calendario y una cantidad de dinero, a montón.

`python detective/muestrario.py --proyecto=<carpeta> --fotos=<carpeta con .png> [--formato=vertical]` dibuja una escena de cada receta nueva sin gastar en IA.

Medido el 19-11: el vídeo entero del CEO en vertical (123,53 s) salió con 17 recetas distintas en 25 escenas. En Motion, con un acta real de 47 escenas y por el camino de la app (`prepararMotionConEstilo`): 27 clips Detective con 10 planos distintos y 20 de Objetos, 104 s en total.

## Cuarenta planos más, de los dos vídeos de referencia (19-11-2026)

John: «de estos vídeos debes sacar», «unos 40 más, diferentes, para que se sienta variada». Las reglas, de dónde sale cada una y la tabla de los 40 (P16-P55) están en `docs/DETECTIVE-REGLAS-PLANOS.md`. Son 30 composiciones vistas tal cual en los vídeos y 10 armadas con las mismas piezas.

- `detective/planos2.py`: el dibujo de 22 piezas nuevas (fondo de lugar, hilos, vecinas, banda que cae, placa, píldora, tarjeta de icono, calendario en tira, ascenso, insignia, documentos apilados, tarjeta «?», cabecera, fichas, cartel, pie, tarjeta de entidad, foto con cinta, frase subrayada, cifra roja, número gigante y paso de cámara).
- `detective/recetas2.py`: qué piezas lleva cada plano y dónde van. `director_auto.py` los engancha en `validar` y `expandir`; `iconos.py` + `iconos.json` dibujan en Python los iconos del catálogo de CIPHER (lucide, licencia ISC).
- **Tres reglas para todos**: el corcho nunca va desnudo (capa `lugar`), por los bordes asoman piezas vecinas (`vecinos`, `hilos`) y toda la escena se acerca despacio (`empuje`, en `motor.cuadro`).
- **Sin foto no hay plano cojo**: `respaldo` (ver las reglas, punto 9). Y una escena sin ninguna foto tiene sus propios planos de papel, bandas y láminas.
- **Solo en vertical.** En horizontal el director no los ofrece y Motion usa los 30 de antes.
- **Crear IA**: el catálogo que lee la IA lleva los 40 y tres reglas más (etiquetas, iconos, fotos en tarjetas). Con la misma respuesta de DeepSeek de antes, las recetas viejas dan el mismo JSON byte a byte (`--reusar`). Una dirección de prueba con el audio del CEO: 10 s, 19 planos distintos en 25 escenas, 6 de los nuevos.
- **Sonidos**: cada pieza nueva suena con la regla que más se le parece (`piezas_nuevas` en `sonidos_reglas.py`).
- **Para mirarlos**: `python detective/muestrario2.py --proyecto=<carpeta> --fotos=<carpeta con .png>` dibuja una escena de cada uno y deja las hojas con el final de cada escena.

## Detective separado y Automático con preferencia (19-11-2026)

John: «Motion Detective tiene sus escenas, debe estar separado; solo cuando se escoge Automático se puede hacer que prefiera las escenas de Detective».

- **Detective** (vertical): `motion_detective.py --todas` dibuja **todas** las escenas, también las que no tienen foto. Ya no se mezcla con Objetos. Objetos solo entra de red, si el Detective no entrega alguna escena (y se avisa). En horizontal sigue como antes: Detective en las escenas con foto y Objetos en el resto.
- **Automático** (vertical): en cada escena, por este orden, Detective si la escena tiene foto, mapa si nombra un sitio, y Objetos en el resto (`combinarAuto` en `motion-mapa.ts`).
- **Cómo elige el plano** (sin IA): primero lo que la frase dice (días → plazo o calendario; año → año o hemeroteca; «dos contratos» → papeles; cifra → cuenta, pagos, contador o montón; «pasó de X a Y» → ascenso; pregunta → duda, incógnita o pixelado; escena de menos de 1,3 s → golpe, veredicto, bandas o portada). Si no, de los planos que la escena puede llevar por sus fotos, etiquetas e iconos, el que menos haya salido en el vídeo, nunca el de la escena anterior. Los dos planos viejos de solo texto sobre rojo salen los últimos.

Medido por el camino de CIPHER (`prepararMotionConEstilo`) con el acta de 47 escenas del proyecto «fff»:

| | Antes (18-11) | Ahora |
|---|---|---|
| Detective | 27 clips Detective (10 planos distintos) + 20 de Objetos, 104 s | **47 Detective, 37 planos distintos, 57 s** |
| Automático | mapa + Objetos | 27 Detective, 4 de mapa y 16 de Objetos, 215 s |

### Primera prueba real dentro de la app (proyecto «ssss», 19-11-2026, 11:17)

Vídeo vertical de 29 s con el audio original, Motion al 24 % en Detective. Motion entregó 9 clips de 9, **los 9 Detective** (`todas: true`, `faltan: []`), en 40 s; el montaje usó 3 (tablero, frase y pantalla). De mirarlo salieron dos reglas:

- **En Motion, el plano está entero en el primer segundo** (`apretar`, en `recetas2.py`; lo llama `motion_detective.py`). El montaje da a cada clip de Motion un hueco más corto que su escena (2,1 s de una frase de 4,3 s) y enseña el PRINCIPIO del clip. Los planos metían las piezas con la voz a lo largo de toda la frase, y lo que entraba tarde no se veía: un rótulo salió a medias («SUTILES» en vez de «NÚMERO 1: CELOS SUTILES»). Además, en Motion el rótulo es el titular del director de CIPHER, no palabras de la voz, y escribirlo «cuando la voz lo dice» lo desordenaba. Ahora las horas de todas las piezas se aprietan en los primeros 0,9 s (o el 45 % del clip) conservando su orden, y el rótulo se escribe seguido. En el Detective entero (Crear IA) no se toca: allí cada escena se ve completa y va con la voz. Las muestras de «Motion puro» (cada clip entero) no enseñaban este fallo: para mirar un plano como lo verá el montaje, `muestrario2.py --motion` (la hoja sale a 1,3 s).
- **La última escena no cae en el cartel de texto.** El remate usa las fotos de todo el vídeo, pero se comprobaba con las de su escena, y al fallar iba directo a «tarjeta». Ahora, si a un plano le falta algo, la escena vuelve a sus planos normales (`generales`). El remate, solo si la escena dura 1,6 s o más. El paso de cámara (P24) no se ofrece en Motion: necesita la escena entera.

## Revisión con vídeos reales (19-11-2026, tarde)

John, antes de guardar: «¿puedes revisar cómo está funcionando todo? ¿puedes hacer una prueba?». Además de los tests, el Detective de Motion se pasó por **todas las actas guardadas** (`visuals-library/test-projects`): 249 actas, 186 con escenas, **5.358 escenas reales**, eligiendo plano y dibujando dos fotogramas por escena (pasado el primer segundo y al final). El banco está fuera del repo, en `C:\graphify\prueba-planosev` (`rev_todas.py`, `rev_una.py`, `analiza.py`, `hojas_reales.py`).

- **Lo que dio**: ningún fallo de ejecución ni de dibujo, ninguna escena sin plano, y en todas el plano está completo pasado el primer segundo (lo único que cambia hasta el final es el movimiento lento del fondo). Vídeo medio: 27 escenas y 20 planos distintos. Automático (27 Detective, 4 de mapa, 16 de objetos en «fff») y horizontal (959 escenas), sin fallos.
- **Lo que se vio al mirar diez ejemplos reales de cada plano** (los muestrarios, con datos escogidos, no lo enseñaban) y se corrigió: la foto de la `hoja` tapaba el título de tres líneas o más (88 de 157); las bandas del `remate` tapaban la tercera fila de fotos; el año gigante de `anio` quedaba entero detrás de la foto en vertical; `partes` mezclaba iconos con un «3» suelto; el montón de billetes salía con «2 millones de personas»; la unidad de una cifra podía ser un verbo («20 SACUDE»); «dejó 1655 muertos» se tomaba por un año; el contador redondeaba los decimales («99,8 %» → «100 %»); el «%» iba suelto y pequeño; una palabra larga se salía de su nota; un rótulo descentrado se salía del cuadro en horizontal; dos cifras seguidas repetían plano; las etiquetas llegaban con su coma al sello. Las reglas, en `docs/DETECTIVE-REGLAS-PLANOS.md` (puntos 11 a 21).
- **Sonidos al exportar**: las escenas Detective de Motion se quedaban SIN sus sonidos cuando el montaje las coloca en la segunda mitad de la frase (lo normal: primero el original, luego Motion), porque la escena se buscaba por «empieza donde empieza el clip». Ahora se busca por su número de escena y sus sonidos se llevan a donde se ve (`llevar_al_hueco`, en `sonidos_timeline.py`). Con el montaje real de «ssss»: de 18 sonidos y ninguno del Detective a 21, con los de sus tres clips.
- **Una trampa del propio banco**: el motor guarda los rótulos ya dibujados por el `id()` de la capa y los vacía al acabar cada escena. Dibujando muchas escenas seguidas sin vaciar esa memoria, una heredaba el rótulo de otra: parecía un fallo del motor y era del banco.

### Qué llega a cada sitio de la app (comprobado el 20-11-2026, leyendo el camino entero)

| Sitio | Formato | Planos | Sonidos |
| --- | --- | --- | --- |
| **Motion → Detective** (vídeo con mezcla) | vertical: todas las escenas; horizontal: solo las que tienen foto | vertical: 52 distintos en la prueba con actas reales (35 de los 40 nuevos y 17 de los de antes; los elige el código, sin IA; no salen `ascenso` ni `papeles`, que piden frases raras, `vecinas`, que necesita la escena entera, ni `desmentido` y `publicado`, que necesitan una cita de verdad); horizontal: 12 de los de antes | los pone «Sonidos al exportar» |
| **Motion → Automático** | vertical | Detective en las escenas con foto | los pone «Sonidos al exportar» |
| **Crear IA → 🕵️ Detective** (el vídeo entero) | vertical u horizontal (desde el 20-11) | en vertical, todos, también los 40 nuevos; en horizontal, los de antes (los elige DeepSeek) | los suyos, dentro de la pista «Voz + sonidos (Detective)» |

- **Crear IA → Detective en vertical (20-11-2026, John: «sí, ponlo»)**. Era solo horizontal: la pantalla fijaba el formato y `crearDetective` lanzaba `crear.py` sin `--formato`, así que los 40 planos nuevos (solo verticales) no llegaban a Crear IA. Ahora el formato se elige (9:16 o 16:9; el cuadrado no vale y sale en vertical): la pasada lo lleva apuntado (`detectiveVertical`), el proyecto nace en ese formato y `crearDetective({ vertical })` pasa `--formato=vertical` (`argumentosDeCrear`, `tests/detective-formato.cjs`). Las pasadas guardadas de antes no lo traen y siguen en horizontal. Ojo: «Formato» recuerda lo último elegido, y hasta hoy elegir Detective lo ponía en 16:9; hay que pulsar 9:16 una vez.
- **Medido**: con el audio del CEO (2 min 3 s) y una voz que ya existía, por el camino de la app (`crearDetective`): 25 escenas en 1080×1920, 3 minutos de reloj, 26 imágenes pedidas (8 por Serper, 18 de Pexels) y 1 sin encontrar. El director (DeepSeek) usó planos nuevos en 5 de las 25 escenas. Mirando ese vídeo salieron las reglas 24 a 27 de `docs/DETECTIVE-REGLAS-PLANOS.md`: 4 de los 25 rótulos perdían sus últimas palabras.
- **Sonidos dos veces (corregido)**: exportar un vídeo de Crear IA → Detective con la casilla «Sonidos al exportar» puesta (lo está por defecto) le añadía 26 sonidos y una segunda cama encima de los suyos (medido con el vídeo del CEO). Ahora `ponerSonidos` no añade nada si el montaje lleva la pista del estilo (`yaTraeSonidos`, `tests/sonidos-export.cjs`).
- **Un solo camino de export**: `export-video` en `index.ts`, llamado desde un solo sitio de la interfaz, con la casilla. No hay otro export que se salte los sonidos.

## Movimiento y reparto de planos (20-11-2026)

John, al ver la muestra de Crear IA en vertical: «lo único que falta es que las imágenes deben tener algo de
movimiento ligero, que no se queden quietas; lo demás se mira bien» y «sí, podrías ajustar en Crear con estos
nuevos planos». Las reglas son la 28 a la 31 de `DETECTIVE-REGLAS-PLANOS.md`.

- **Fotos vivas**: `motor.foto_viva` (la foto, con un 7 % de sobra, se mueve dentro del marco) en `capa_tarjeta`, y
  lo mismo en la foto con cinta (`planos2.capa_foto_cinta`). La sombra se calcula una vez (`con_sombra_fija`).
- **Cámara**: `motor.plan_de_empuje` (mide cada pieza pintándola sola sobre un lienzo liso, sin contar su sombra) y
  `motor.zoom_fijo` (acerca dejando quieto ese punto; `zoom_centro`, el de antes, centraba el recorte y con un foco
  descentrado lo que quedaba quieto era una esquina). Las cifras están arriba del todo de `motor.py` (`EMPUJE_MAX`,
  `SEGURA`, `ASOMA`, `MAS_FUERA`). Vale en vertical y en horizontal, en Crear IA y en Motion.
- **Medido con las 249 actas reales** (5.358 escenas en vertical, 2.472 en horizontal): ningún fallo, los mismos
  planos que antes, y la cámara se mueve en el 95 % de las escenas verticales y en todas las horizontales. Ninguna
  pieza entra en una franja de la app donde antes no había nada, salvo en 2 escenas verticales (9 puntos, arriba) y
  1 horizontal (5 puntos, abajo). Medir una escena antes de dibujarla cuesta 0,4 s de mediana.
- **Lo que cuesta dibujar**: la foto viva se vuelve a armar en cada fotograma (medido en 5 escenas con muchas
  fotos: 29,0 s → 42,7 s).
- **Director de Crear IA (vertical)**: regla 17 (reparto: al menos la mitad de las escenas con los planos del
  tablero o del expediente, ninguno más de 2 veces) y el remate con las fotos del vídeo. Antes usaba los nuevos en 5
  de 25 escenas; con la regla, 16 de 25 y 22 de 42 en dos pruebas solo del director, y 12 de 25 en la muestra entera
  (`prueba-planos/rev/muestra-mov`, mismo audio del CEO).
- **Banco**: `rev_una.py --margen` guarda por escena cuánto se acerca la cámara (`empuje`, `punto`) y cuánta tinta
  entra en cada franja sin y con movimiento (`mete0`, `mete1`); `rev_margen.py` dibuja los dos fotogramas con las
  líneas de margen. Las sombras no cuentan como tinta.

## Detective con stock (20-11-2026)

John: «Motion Detective se une a vídeos de stock, para que no queden tan vacíos»; «cuando hay varias imágenes va un fondo
y las cosas más calmadas, pero cuando hay fondo y poco texto se coloca vídeo»; «ahí sí serviría ese estilo tipo difuminado
viejo». Es la fase 1 de tres (2: stock también para las frases de poco texto; 3: el Detective sale de Motion y luego se
quita Motion Objetos, cuando sus plantillas vivan en Motion Mapa).

- **El botón 🕵️ Detective** (barra del editor, junto a 🖼️ Imágenes; solo vertical y con un montaje que tenga stock): para
  cada clip de stock deja un vídeo y lo pone ENCIMA como capa (`shared/capas.ts`, campo `origen: 'stock-detective'`). El
  montaje de abajo no se toca (ni el reparto entre fuentes ni la descarga del stock). Sale en la vista previa y en el
  export; Ctrl+Z o ✕ lo quitan; volver a pulsar lo rehace sin tocar las capas puestas a mano.
- **La regla de John, plano a plano** (`detective/stock_detective.py`): con dos o más fotos (tablero, firma, registro…), el
  plano del Detective tal cual, calmado; con fondo y poco texto (bandas, golpe, nudo, frase, rótulo, pincel…), el plano con
  el VÍDEO de stock detrás en lugar del corcho o de la foto quieta, con acabado viejo; los planos de papel con letra oscura
  (hoja, portada, apunte, cuenta…), por ahora, el stock con las cosas encima, en dos tomas.
- **Las cosas** (nombre y cargo, banderas, cifras, iconos, la X, calendario, fuente, barra del plazo): las marca el director
  en su palabra (una llamada a DeepSeek; con «fff», 106 s, 3.796 tokens) y el código comprueba que no se invente nada. Una
  cosa se ve al menos 0,9 s; la X solo tacha algo que está a la vista (sin eso caía sobre la cara de una persona); encima de
  un plano del Detective solo van las esquinas de arriba y la fuente, y nunca lo que el plano ya escribe.
- **Subtítulos**: encima de los planos del Detective no salen (ya llevan título); encima del stock con cosas, sí. La misma
  cuenta en la vista previa y en el export (`tramosSinSubtitulosConCapas`, `shared/stock-detective.ts`).
- **Banderas**: las del mapamundi (`MAPA_DIR`; OpenMoji, CC BY-SA 4.0) pasadas a PNG una vez con su Chromium
  (`detective/banderas_png.js`). El vídeo que las enseñe lleva el crédito «Banderas: OpenMoji, CC BY-SA 4.0»: el botón lo avisa.
- **Medido** con «fff» por el mismo camino que la app (`prueba-planos/probar_stock_detective.cjs`): 16 capas (9 con el vídeo
  detrás, 2 tableros, 5 stock con cosas) en 2 min 48 s; 50 cosas marcadas y 4 descartadas. Pruebas: `tests/stock-detective.cjs`
  7/7; con capas, subtítulos, Detective y sonidos, 48/48. tsc sin errores nuevos.
- **Falta**: letra clara para los planos de papel; probarlo dentro de la app con un export; horizontal.

## Lo que falta

- **Probar dentro de la app**: Motion en Detective con todo lo de hoy (la prueba de «ssss» de las 11:17 es anterior), Motion en Automático y un export con «Sonidos al exportar». Fuera de la app, por el mismo camino, está todo probado.
- **Crear IA → Detective en vertical dentro de la app**: probado por el mismo camino desde fuera, con una voz que ya existía. Falta un vídeo entero hecho en la app (genera voz: gasta ElevenLabs).
- **Planos pobres sin datos**: con actas antiguas (sin titular ni etiquetas) `portada`, `duda` y `veredicto` quedan en un titular sobre una hoja vacía. Las actas de hoy traen siempre titular y etiquetas, así que no pasa; si un director dejara de darlas, volvería.
- **Horizontal**: los 40 planos nuevos no están adaptados.
- **Fotos para las escenas que no tienen**: el Detective de Motion no busca nada; 20 de las 47 escenas de «fff» van sin foto. Se podría buscar con el resolutor de Visuales.
- **Cifras inventadas**: el director puso «100 PRUEBAS» donde la voz no da ninguna cifra. Una cifra tiene que estar en la voz.
- **La foto del caso** sale solo si el guion la nombra; con «es un infiel» no basta. Haría falta investigar el tema en la web.
- **Verificador** inestable con personas reales (la misma foto sacó un 7 y un 1).
- **Derechos**: las fotos de prensa se avisan, pero no se sustituyen.
