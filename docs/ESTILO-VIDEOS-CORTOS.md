# Estilo «Vídeos cortos» para Crear con IA — plan por fases

Pedido de John (9-11-2026). Estado: **plan, sin código**. Se hace antes que «Podcast»: tiene un solo
audio (la voz de John), así que reutiliza casi todo el camino de hoy y no toca la sincronía.

Reglas de siempre: una fase a la vez; `npx tsc --noEmit` tras cada cambio; prueba real antes de
dar una fase por buena; **ningún commit sin el sí de John**; antes de guardar algo que importe el
main o la pantalla, comprobar que no hay nada generándose (reinicia o recarga CIPHER).

---

## Qué es (en palabras de John)

Reutilizar vídeos cortos (3-4 min) que ya circulan, **transformándolos** para que sean propios y
no den problemas de copia:

- Entra un vídeo **de cualquier sitio**, y **siempre se transcribe**.
- Se **reescribe con su estilo narrativo («Mi estilo»)**, **investigando lo que se habla** para
  desarrollar bien la idea. Narra **siempre con su voz**.
- **Se cuenta en otro orden**: empezando por el final, o por la mitad, volviendo al principio y
  terminando.
- **El cuerpo** reutiliza el vídeo original: **~70 % original y ~15 % stock**. El stock va en
  **cortes rápidos de 1,5 a 2 s**, y el resto son visuales y Motion.
- **Encima del original van imágenes reales recortadas (sin recuadro) e iconos**, que cubren
  **~90 % del tiempo** de original: le dan vida y lo hacen distinto del original.
- **El final (~30 s)** mezcla todo lo que hay a partes iguales y completa la idea. En el total,
  el stock queda en **~20 %**.
- **Subtítulos normales.**

## Qué hay ya en CIPHER (revisado el 9-11)

| Pieza | Dónde | Estado |
|---|---|---|
| Bajar vídeos de un enlace | `descargas.ts` (yt-dlp) | ✅ |
| Transcribir + corregir | Whisper + `corregir-transcripcion` | ✅ |
| Subtítulos de YouTube si los hay | `sacarTexto` en `estilos.ts` | ✅ |
| «Mi estilo» + investigación | Estilos narrativos (ficha, investigación, reescritura) | ✅ |
| Voz de John | ElevenLabs | ✅ |
| Colocar el original según el guion nuevo | emparejamiento (`sourceMatches`) del director | ✅ |
| Stock verificado, visuales, Motion | montaje local | ✅ |
| Buscar y verificar fotos reales por frase | `imagenes-escena.ts`, `buscar-externo.ts`, verificadores | ✅ |
| Icono como imagen | `icono-png.ts`, `red-de-iconos.ts` | ✅ |
| Quitar el fondo de una foto | `rembg` (Python) | ✅ instalado; falta usarlo |
| Dónde está la persona en cada plano | `encuadre-original.ts` | ✅ (sirve para no tapar caras) |
| Capas encima del vídeo, en preview y export | `capas.ts`, `capas-export.ts` (9-11) | ✅ a pantalla completa; falta en pequeño |
| Subtítulos | `subtitulos-*` | ✅ |

**Lo que falta de verdad:** (1) el orden distinto de la historia, (2) el reparto por tramos
(cuerpo / final), (3) el stock rápido de 1,5-2 s, (4) **las pegatinas**: fotos recortadas e iconos
encima del original, (5) juntarlo como un estilo de Crear con IA.

---

## Fase 0 — Banco de prueba y medida de partida

- Elegir con John **3 vídeos reales cortos** (3-4 min) de los que ya usa, de sitios distintos.
- Pasarlos por Crear con IA tal como está hoy y guardar lo que sale: guion, porcentajes reales del
  montaje y duración de cada plano de stock.

**Control:**
- [x] Los 3 vídeos, su transcripción y su hoja de fotogramas quedan guardados para comparar
      (`C:\graphify\banco-videos-cortos\`, fuera del repo: los .mp4 no van en git).
- [ ] La pasada por el Crear con IA de hoy: queda pendiente (gasta voz de ElevenLabs y necesita
      CIPHER abierto).

### Resultado de la fase 0 (9-11-2026)

| Vídeo | Duración | Formato | Idioma | Voz | Qué se ve | Texto quemado |
|---|---|---|---|---|---|---|
| v1 guerra de los Cien Años | 97,6 s | 720×1280 | inglés | 89 s de 97 | dibujos 3D, mapas | sí, a ~71 % del alto |
| v2 gobiernos y familias | 112,9 s | 960×720 (horizontal) | español | 100 s de 113 | pictogramas blancos sobre azul, marca @Nonosconoces | sí, debajo de la imagen |
| v3 ojos rojos | 56,6 s | 720×1280 | español | 48 s de 57 | ilustración animada del ojo | sí, a ~18 % del alto, y etiquetas en medio |

Lo que cambia respecto al plan:
1. **Duran 1-2 min, no 3-4.** Un final fijo de 30 s sería entre la cuarta parte y la mitad del vídeo.
2. **Los tres llevan los subtítulos del original quemados en la imagen.** Con la voz de John y la
   historia en otro orden, ese texto ya no coincide con lo que se oye, y chocaría con nuestros
   subtítulos. Hay que taparlo o recortarlo (decisión 5).
3. **Ninguno tiene una persona hablando**: son animaciones. Las pegatinas no pueden guiarse por la
   cara; tienen que evitar el dibujo principal y el texto quemado.
4. **El inglés no es problema en este estilo:** el audio original no se usa (narra John), solo el
   texto para saber de qué habla.
5. **La transcripción tiene los fallos de siempre** («Dome Remy» → Domrémy, «Si tienes de vez» →
   bebés, «en Sancha» → ensancha, «En vías se lo» → Envíaselo): la corrección de Whisper los arregla.
6. **v2 es horizontal:** recortarlo a vertical pierde los lados de cada pictograma (decisión 6).

## Fase 1 — Entrada y texto

- Enlace de cualquier sitio, o archivo local. Duración esperada de 3-4 min; **por encima de 6
  minutos, aviso** (este estilo es para vídeos cortos).
- Texto: los subtítulos si es YouTube y los trae; **si no, Whisper** (aquí sí vale: es corto) y
  después la corrección de siempre.

**Control:**
- [ ] Un vídeo de YouTube con subtítulos y uno de Instagram sin ellos dan texto con los tiempos
      de cada palabra.

### Hecho (11-11-2026, sin commit)

- Nueva entrada en Crear con IA: **«📁 Vídeo de tu PC»** (botón o soltar el archivo). Va por el
  mismo camino que un enlace salvo la descarga: el paso se llama «Importar», mide el vídeo con el
  reproductor (si se movió o se borró, se para y lo dice) y lo pone en el proyecto. El vídeo **no
  se copia**: se usa donde está.
- **Texto: Whisper siempre**, con la corrección de siempre, igual que el enlace de hoy. Los
  subtítulos de YouTube no hacen falta: en un vídeo de 1-2 min Whisper tarda menos de un minuto
  (medido con el banco). Así no se toca nada de la lista NO TOCAR.
- El nombre del proyecto sale del nombre del archivo, **sin emojis** (los tres del banco los traen).
- El aviso de «más de 6 minutos» va con el estilo (fase 6): hoy cualquier vídeo es válido.
- Tocado: `src/renderer/src/CrearIA.tsx` y `src/renderer/src/main.tsx`. `tsc` en 0 y
  `tests/crear-ia-guardado.cjs` 8/8.

**Control nuevo:**
- [x] John eligió un vídeo de su PC (`Downloads\suibr.mp4`, 11-11-2026): pasó Importar y Transcribir,
      la transcripción es la de ese vídeo y salieron los 3 guiones. Con 30 s pedidos salieron 41 s,
      43 s y 1:04: es el desfase de duración ya conocido de la reescritura (fase 2).
- [ ] Moviendo el archivo antes de pulsar Crear, se para en «Importar» con el aviso.

## Fase 2 — El guion: su estilo + investigación + otro orden

- Se reutiliza «Mi estilo» y la investigación de Estilos narrativos. **No se toca el prompt maestro**
  (lista NO TOCAR): es un camino propio del estilo, como ya hace Estilos narrativos.
- Pasos: sacar la idea central y lo que afirma el vídeo → investigar → elegir el orden → escribir.
- **El orden** lo propone la IA según lo que mejor enganche (ver la decisión 1). Las 3 propuestas
  de siempre pueden usar órdenes distintos, y cada una dice cuál usa.
- El guion marca su **CIERRE (~30 s)**: completa la idea con lo investigado.
- Los hechos del vídeo **no se cambian**: solo el orden y la forma de contarlos. Lo investigado va
  con su fuente.

### Hecho (11-11-2026, sin commit)

Decisiones de John (11-11): bloque aparte (el prompt maestro no se toca), la IA elige el orden,
cierre del 25 % entre 15 y 30 s, y franja fija sobre el texto quemado (esto último, en la fase 3).

- En Crear con IA, con un vídeo de origen (enlace o del PC), sale **«Tipo de vídeo: Normal / ✂️
  Vídeos cortos»**.
- `src/shared/videos-cortos.ts`: el bloque para el guionista, que entra por el mismo hueco que los
  datos investigados, y `segundosDeCierre`.
- **El orden lo asigna el programa**: la reescritura solo puede devolver texto hablado, así que la
  IA no tiene dónde decir qué orden usó. A empieza **desde el final**, B **desde la mitad** y C con
  **orden libre**. Cada tarjeta lo enseña.
- **El cierre es el último párrafo**, sin etiqueta. `cierreDelGuion` lo saca y la fase 3 lo buscará
  en la voz.
- En este tipo no se pasa el «gancho probado» del original, que pide conservar el arranque y
  chocaría con el orden nuevo. Además, la investigación va siempre activada.
- No se combina con el plan legal: los dos deciden la estructura del guion.
- `tsc` en 0; `tests/videos-cortos.cjs` 4/4; `crear-ia-guardado` y `prompt-estilo` siguen pasando.

**Control:**
- [ ] En los 3 vídeos del banco, cada propuesta dice su orden y lo cumple.
- [ ] Cada propuesta tiene un cierre de 25-35 s.
- [ ] Ningún dato del original queda contradicho.

## Fase 3 — Montaje por tramos: cuerpo y final

- **Cuerpo:** original ~70 %, stock ~15 %, visuales y Motion el resto.
- **Final (~30 s, el CIERRE):** las fuentes a partes iguales.
- Hoy los porcentajes son UNOS para todo el vídeo: hay que poder dar unos al cuerpo y otros al
  final. Se hace en el reparto del montaje (`local-mix`), por escenas. La voz es una sola, así que
  la sincronía no cambia.
- El original sigue colocado por el emparejamiento: aunque la historia se cuente en otro orden,
  cada frase lleva el trozo del original que habla de lo mismo.

### Hecho: el reparto por tramos (11-11-2026, sin commit)

- **El cierre va sin original**: stock, Visuales y Motion a 34/33/33. Con original, el stock total
  saldría ~17 %; sin él, ~20 %, que es lo que pidió John. Además, el cierre es lo investigado y el
  original no lo dice. El cuerpo va a 70/15/8/7 (original, stock, Visuales, Motion).
- **No se toca `planLocalMix`**: `src/shared/mix-tramos.ts` lo llama una vez por tramo y junta los
  planes. Funciona porque cada recurso es de su escena.
- **Dónde empieza el cierre**: `escenaDelCierre` busca las 6 primeras palabras del último párrafo
  del guion entre las frases de la voz (vale con 4 bien oídas). Si no aparecen, cuenta palabras desde
  el final. Si no se encuentra, se monta todo con el reparto del cuerpo y se avisa en la consola.
- **Si al cierre le falta material**, prueba primero 25/25/25/25 y después el reparto del cuerpo, en
  vez de dejar segundos sin imagen.
- **Las barras de Crear IA no cuentan** en este tipo: el proyecto toma el reparto del cuerpo, que
  también es lo que hace que se prepare el stock, Visuales y Motion.
- `tests/mix-tramos.cjs` 7/7. `tsc` en 0, y `local-mix`, `videos-cortos` y `crear-ia-guardado`
  siguen pasando (50 en total).

**Arreglo para TODOS los vídeos (11-11-2026): el mismo trozo del original ya no sale dos veces.**
En el vídeo de los inmigrantes de John (tipo Normal, 30 s), el director emparejó 4 frases con el
segundo 71,6, 2 con el 0,0 y 2 con el 41,96, y en el montaje se veían 2 parejas de clips iguales.
`src/shared/original-sin-repetir.ts` hace que cada frase que pide un trozo ya usado siga desde donde
acabó el anterior; si no queda original por delante, la escena no lleva original y la cubre otra
fuente. Con los datos de ese proyecto: de 2 parejas repetidas a 0. `tests/original-sin-repetir.cjs` 3/3.

**Pendiente de esta fase:** la franja fija sobre el texto quemado del original (3b).

**Control:**
- [ ] En los 3 vídeos, los porcentajes reales del cuerpo y del final quedan a ±5 puntos de lo pedido.
- [ ] El montaje cuadra fotograma a fotograma con la voz y el export pasa.

## Fase 4 — Stock rápido (1,5 a 2 s por toma)

Es la fase 3 pendiente de `docs/EDICION-RAPIDA.md`. Cada trozo tiene que ser **otra toma**: partir el
mismo clip no se nota.
- Opción A (gratis): otros momentos del mismo vídeo de stock (`_raw.mp4`).
- Opción B: 2-3 tomas verificadas por escena (más búsquedas y verificaciones).
- Se empieza por A y se mide; si se ven tomas repetidas, se pasa a B.

**Control:**
- [ ] Todos los trozos de stock miden entre 45 y 60 fotogramas, salvo escenas más cortas que 1,5 s.
- [ ] En una hoja de fotogramas, trozos seguidos no se ven iguales.

## Fase 5 — Pegatinas: fotos recortadas e iconos encima del original (lo nuevo)

**Qué:** mientras se ve el original, encima aparecen **fotos reales sin fondo** e **iconos** de lo
que se está diciendo, el **~90 % del tiempo** de original.

- **Qué poner:** por cada frase, lo que nombra. Persona, lugar o cosa = foto real (búsqueda y
  verificación de siempre); idea o acción = icono (`red-de-iconos`).
- **SIEMPRE DENTRO DEL TEMA PRINCIPAL (John, 11-11-2026):** antes de buscar nada se saca, una vez
  por vídeo, **el tema principal y sus personas, lugares y cosas relacionadas**. Ejemplo: un vídeo
  de los inmigrantes con Trump → Donald Trump, la Casa Blanca, agentes de ICE. Cada imagen sigue
  la narración tal cual, frase a frase, pero se busca y se verifica **dentro de ese tema**: tiene
  que encajar con lo que se dice y con el tema a la vez. Si una frase no nombra nada concreto, la
  imagen sale de lo más relacionado del tema con esa frase, no de una idea suelta.
- **Por qué (John):** se reutilizan vídeos virales, y las imágenes, el stock y el cierre le quitan
  peso al original para no dar problemas de copia. Solo en «Vídeos cortos».
- **Quitar el fondo:** `rembg` en la PC de John, gratis. Medir con 20 fotos reales antes de seguir:
  si los bordes salen mal, John decide.
- **MEDIDO (11-11-2026), 20 fotos reales de los proyectos de John:**
  - **Modelos y tiempos:** `u2net` tarda 0,21 s por foto y `isnet-general-use`, 0,78 s. Cada uno
    bajó una sola vez unos 176 MB a `~/.rembg/models`.
  - **Salen bien** las fotos con **un sujeto claro**: personas, figuras, móviles, el ADN, un grupo
    de personas. **Salen mal** los cuadros, los grabados, los mapas, los documentos y las escenas
    amplias, porque no tienen un sujeto.
  - **Regla para decidir sola, sin mirar:** se acepta si lo opaco es ≥ 5 % de la foto, lo
    semitransparente ≤ 30 % de lo opaco y el recorte no ocupa casi todo el cuadro (≤ 90 %, si no
    es un rectángulo). Se prueba primero `u2net` y, si falla, `isnet`. Con esa regla se aceptan
    12 de 20 y se apartan todas las rotas; solo una es dudosa (el herbario).
  - **Lo que no pasa no entra:** se prueba con otra foto o se pone un icono. Para tener más fotos
    que salgan bien, la búsqueda pide «… png» / «fondo transparente», y una foto que ya trae
    transparencia se usa tal cual.
- **PRUEBA DEL PROMPT (11-11-2026, vídeo de los inmigrantes, 9 clips del original):**
  `src/shared/pegatinas-prompt.ts`, una llamada a DeepSeek por vídeo (6 s y 1.800 tokens). Sacó
  bien el tema y sus elementos (Trump, el Capitolio, ICE, la frontera, el dinero, la placa, la
  cámara corporal), y cada clip pidió algo de lo que se dice. Se buscaron las 9 con la web y
  Serper (9 créditos), y las 9 pasaron la regla de recorte. Mirando la hoja sobre los fotogramas
  reales, 4 de 9 salen bien: el Capitolio, Trump, Trump firmando y el sello de Seguridad Nacional.
  **Fallos, y cada uno pide una pieza nueva:**
  1. **«immigrants» trajo un letrero con texto** («Emigrantes») y **«body camera», un brazo**. La
     regla de recorte no ve qué es la imagen, así que hace falta **verificar con visión** (DeepSeek)
     que muestra lo pedido y que no es texto.
  2. **Repite lo que ya se ve**: el Capitolio, los billetes y la nevera ya salen dibujados en ese
     clip del original. El verificador tiene que mirar la pegatina **junto al fotograma** y
     descartar la que repite.
  3. **Tapa el texto quemado del original** («deport…es. Pero»): el sitio fijo arriba no vale. Hay
     que elegir el sitio en cada clip, lejos del texto y de lo principal del dibujo.
  4. **Las imágenes anchas salen diminutas** (los billetes): el tamaño va por **superficie**, no
     por ancho.
- **SEGUNDA PRUEBA, con el verificador (11-11-2026):** `promptVerificarPegatina` + `elegirPegatina`
  en `pegatinas-prompt.ts`. Es una llamada a `deepseek-flash` por clip, con el fotograma dividido en
  6 zonas (dentro de los márgenes y por encima de los subtítulos) y hasta 3 candidatas. Opinión de
  John sobre la primera hoja: el brazo «no tiene que ver nada»; el policía está bien, pero «debe
  quedar donde no tape las cosas, al lado».
  - **Lo que caza:** descarta el brazo (nota 1), los letreros de texto y lo que repite el dibujo
    (el Capitolio, los billetes y la nevera ya salían en ese clip).
  - **El sitio:** con solo zonas libres, 5 de 9 se quedaban sin imagen, porque los vídeos de John
    llenan el cuadro. Si no hay ninguna libre, se usa la que menos tapa (nunca texto ni caras), con
    la pegatina más pequeña (6 % del cuadro en vez de 9 %).
  - **Resultado:** 5 de 9 con imagen (Trump, Trump firmando, la placa de ICE, el agente y el
    uniforme). 3 sin imagen porque todo lo encontrado repite el dibujo, y 1 porque el verificador
    no respondió.
  - **Coste:** todos a la vez, 148 s y 122.000 tokens de `deepseek-flash`, unos 2 céntimos.
  - **Tercera vuelta (11-11-2026), tras la opinión de John:**
    - **Lo nuevo:**
      - El uniforme sin persona «está incompleto»: se pregunta `completa` (sujeto entero, con su cara, sin cortar) y descarta.
      - Lo que repite el dibujo SÍ vale como apoyo (la nevera, los billetes): `repite` ya no descarta.
      - El JSON roto por las comillas de un letrero se repara al leerlo.
      - Segunda búsqueda: DeepSeek propone otra consulta sabiendo qué salió mal.
    - **Resultado:** 5 de 9 con imagen (Trump, Trump firmando, la placa de ICE, la nevera y el Capitolio). La segunda búsqueda no sumó ninguna.
    - **Por qué no sumó:**
      - **Serper sin créditos** («Not enough credits») y **Brave con 402** («Prepaid credit balance is insufficient») con la clave del `.env` de CIPHER. John dice que Brave sí tiene créditos: hay que mirar qué clave o qué plan es.
      - Sin la web solo quedan Pexels, Pixabay y Wikimedia. Para cosas concretas traen lo que no es: «police bodycam» dio retratos de modelos.
    - **Conclusión:** para llegar al 80-90 % que pide John hace falta la búsqueda web con créditos. Los bancos gratis no bastan para personas y cosas concretas.
  - **Cuarta vuelta, con Serper recargado (11-11-2026): 7 de 9 con imagen, todas comprobadas ya puestas.**
    - **Verificar SIN razonar** (`thinking: disabled`): el clip con letreros se quedaba razonando los 8.000 tokens y no contestaba nunca (3 de 3). Sin razonar contesta en 2-3 s, juzga las imágenes igual y los 9 clips salen en 2,7 s con 16.000 tokens, frente a 150 s y 134.000.
    - **Pero sin razonar acierta menos las zonas** (un billete tapaba «setenta mil»). Por eso se añade la **comprobación del sitio**: se monta la pegatina, se le enseña el resultado y se pregunta solo «¿tapa texto, una cara o lo principal?». Si dice que sí, se prueba la siguiente zona (hasta 4). Corrigió los dos fallos.
    - **Segunda búsqueda:** «Trump firmando» trajo FIRMAS (texto), y con «Trump executive order» salió Trump con la orden firmada, nota 10. DeepSeek renumera el clip cuando se le pasa uno solo («i»: 0), así que se empareja por orden.
    - **Sin imagen quedan 2:** los billetes, porque el clip está lleno de texto y tapa algo en las 4 zonas, y la placa, sin zona. Pasa en clips donde el original ya ocupa todo el cuadro.
  - **Vídeo animado de prueba (11-11-2026):** `C:\graphify\banco-videos-cortos\inmigrantes-con-pegatinas.mp4`
    (el montaje real con la voz y las 7 pegatinas; entran con rebote en 0,35 s, flotan ±6 px y salen
    con un fundido de 0,3 s). A John le gustó la hoja y pidió verlo animado.
    - **Fallo visto en los fotogramas:** el texto quemado del original CAMBIA durante el clip (sale
      palabra a palabra y cambia de ancho). La comprobación del sitio solo miraba el fotograma del
      medio, así que el Capitolio tapa «¿Qué les pasa a los» en el segundo 2 y la nevera roza
      «tres años… cambia». **Arreglo:** detectar UNA vez por vídeo la franja donde vive el texto
      quemado (es la fase 3b) y no usar nunca las zonas que la tocan, en vez de fiarse de un fotograma.
  - **DENTRO DE CIPHER (11-11-2026, sin commit):**
    - **Las piezas:** `src/main/visuals/pegatinas.ts` (`prepararPegatinas`, `pegarPegatinas`, `leerPegatinas`,
      `activarPegatinas`) y `src/main/visuals/pegatinas-py.ts`, que lleva el ayudante de Python para recortar,
      preparar, componer y animar.
    - **El manejo:** las órdenes `pegatinas-preparar`, `-leer` y `-activar`, y `onPegatinasProgreso` en el preload.
    - **Crear IA:** con «✂️ Vídeos cortos» hay un paso «Pegatinas» después del montaje, que se reanuda tras un corte.
    - **Vista previa:** el reproductor las enseña encima (z 16, por debajo de los subtítulos) con la misma
      animación que el export.
    - **Export:** una pasada después de las capas y antes de la música y los subtítulos. Lee
      `pegatinas/manifiesto.json` del proyecto.
    - **Probado con el módulo real** sobre una copia del vídeo de los inmigrantes: 6 de 9 clips con imagen en 63 s,
      con 1.900 tokens de DeepSeek, 29.600 de flash y 9 búsquedas web. El export tardó 14 s y dio 896
      fotogramas, igual que sin pegatinas.
    - **Todavía no:** solo vertical; no hay mover, borrar ni Ctrl+Z en la línea de tiempo; se apagan con
      `pegatinas-activar`, pero sin botón.
  - **Del 90 al 100 % de los clips (11-11-2026, John: «hace falta que esté entre el 90 y el 100 % de los clips de
    original, para que no me marquen por copia»).** Vídeo de las drogas (`…1506`, 15 clips del original):
    - **Antes: 9 de 15.** Las 6 restantes no fallaban por la imagen, sino por el sitio.
    - **Dos vueltas para el sitio.** La 1.ª, de tamaño normal, prueba las 6 zonas y no puede tapar ni texto, ni
      caras, ni lo principal. La 2.ª va a la mitad de superficie (4,5 %) y solo prohíbe tapar texto y caras.
      Así salieron 15 de 15, pero en el export 5 tapaban el texto quemado, porque ese texto sale palabra a
      palabra y el fotograma comprobado tenía el hueco libre.
    - **La franja del texto, una vez por vídeo:** se le enseñan 9 fotogramas con una regla del 0 al 100 al lado y
      se le pregunta entre qué marcas vive el texto. Midió del 16 al 31 %. Las zonas que tocan la franja (con
      un margen de ±3) se recortan o se descartan antes de probar nada.
    - **Resultado: 14 de 15 (93 %) y ninguna tapa el texto** en el export. Tardó 87 s y costó 2.500 tokens de
      DeepSeek, 55.000 de flash y 15 búsquedas web.
  - **Por qué John no veía imágenes en sus vídeos (11-11-2026, tarde), y el arreglo:**
    - **La causa:** sus cuatro vídeos se hicieron como «Normal». En el almacén de la pantalla, el tipo de
      vídeo solo se había guardado una vez y como `false`: el selector estaba abajo, pequeño y en «Normal»
      de entrada, y él elegía el enlace y «Mi estilo» esperando las imágenes.
    - **«Vídeos cortos» viene marcado de entrada** con un enlace o un vídeo del PC (clave nueva
      `crear-ia:tipo-video`). Con el plan legal se apaga solo, sin bloquear.
    - **El selector va arriba**, en dos tarjetas grandes. El botón Crear dice qué tipo se va a hacer, y la barra
      de pasos lo enseña durante todo el vídeo.
    - **Botón «🖼️ Poner imágenes»** en la pantalla de «Video montado», para un vídeo que salió Normal.
    - **Botón «🖼️ Imágenes» en la barra del editor**, junto a Subtítulos: las pone en cualquier proyecto ya
      montado, las apaga o enciende, y «↻» las vuelve a buscar.
    - `tsc` en 0 y 41 pruebas pasan. **Sin probar todavía en la ventana de John.**
  - **Falta:** (a) cuando todo repite, una segunda búsqueda con OTRO elemento del tema;
    (b) zonas más finas, porque Trump firmando roza la Casa Blanca; (c) reintentar al verificador
    que no responde.
- **Dónde:** **sin tapar la cara** de quien habla. Se usa el análisis de encuadre para ponerla en
  el lado contrario, en un tamaño fijo (~40 % del ancho) y dentro de los márgenes de plataforma.
- **Cuánto:** una pegatina cada 2-3 s, con una entrada y una salida cortas (aparece con rebote y
  se va con fundido). Una a la vez.
- **Cómo se ve y se edita:** como las capas de hoy, en una pista propia («Pegatinas»): se ven en la
  vista previa, y se pueden mover, cambiar de tamaño, borrar y deshacer con Ctrl+Z.
- **Export:** una pasada más, después de las capas y antes de la música y los subtítulos.
  Imágenes fijas con transparencia, puestas solo en su tramo; se hace por tramos, como las capas,
  para no repetir el atasco de memoria de `overlay`.

**Control:**
- [ ] En los 3 vídeos, las pegatinas cubren entre el 85 y el 95 % del tiempo de original.
- [ ] Ninguna tapa la cara (hoja de fotogramas).
- [ ] Cada foto verificada concuerda con su frase.
- [ ] Export con los fotogramas exactos y el audio idéntico.

## Fase 6 — Juntarlo como estilo de Crear con IA

- Selector de estilo en Crear con IA: **«Vídeos cortos»**.
- Una sola parada, como hoy: eliges el guion entre 3. Después todo va solo: voz, montaje por
  tramos, stock rápido, pegatinas y subtítulos normales.
- Lo que se genera se guarda en el proyecto: si se corta (un apagón), se sigue donde iba.

**Control:**
- [ ] Un vídeo de principio a fin desde un enlace, sin tocar nada; John lo exporta y lo da por bueno.

---

## Decisiones (con un valor por defecto para no frenar)

1. **El orden de la historia:** por defecto, la IA elige en cada propuesta entre «desde el final»
   y «desde la mitad → principio → final», y lo dice. ¿O lo eliges tú en cada vídeo?
2. **Quitar el fondo:** por defecto `rembg`, gratis y local. Si los bordes salen mal en la medida,
   se valora un servicio de pago.
3. **Las pegatinas:** por defecto una a la vez, en el lado contrario a la cara y al ~40 % del ancho.
4. **El final:** por defecto 30 s. Tras la fase 0: **el 25 % del vídeo, entre 15 y 30 s**.
5. **El texto quemado del original** (fase 0): por defecto, **nuestro subtítulo se pone encima, con
   fondo opaco**, en la misma altura que el texto del original (se detecta en cada vídeo). Otras
   opciones: ampliar para sacarlo del cuadro (pierde imagen) o una franja de color.
6. **Un original horizontal:** por defecto, el vídeo sale vertical y el original va ampliado al
   centro con el encuadre automático; ¿o sale horizontal como el original?

## Lo que no promete este plan

Las pegatinas, el orden distinto y la voz propia hacen el vídeo **mucho más distinto** del
original, pero **ningún cambio garantiza** que una plataforma no lo detecte: comparan audio e
imagen con sus propios sistemas.
