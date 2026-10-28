# Tanda 004 · R69–R80

**Estado: validada e INSTALADA** como `2026-10-27.1` (92 plantillas en total, puerta 92/92).
Para deshacerlo: `node scripts/instalar-tanda-plantillas.cjs --revertir`.

> **Dónde se edita.** Cada `packages/<paquete>/scene.js` es **la fuente**, igual que en las tandas
> 001 a 003: se toca ahí y se recalcula el `engineSHA256` del índice. Estos dos se montaron a
> partir de fragmentos (`_infra.js`, `_hueco.js`, `_defs-*.js`, `_interfaz.js`) que **no se
> versionan a propósito**: tener dos copias del mismo código invita a editar la que no es y dejar
> el hash sin cuadrar, y entonces la puerta tumba el catálogo entero.


**Doce plantillas, todas SIN hueco de imagen.** Nada construido todavía: esto es para leer y
corregir antes de dibujar nada.

## De dónde sale cada una

Dos fuentes, y conviene distinguirlas porque pesan distinto:

**(A) El vídeo de Síndrome y la IA** (1:22, 26 tiempos, 234 palabras, sólo audio). Se le
contaron **19 movimientos de guion**: el catálogo cubre 9 y le faltan 10, que son **8
movimientos distintos**. Es un guion real, así que estas ocho son las mejor justificadas.

**(B) La rejilla medida** sobre 1.388 elecciones reales. Dos funciones muy usadas tienen una
sola variante sin hueco, y dos no tienen ninguna:

    funcion      usos  sin hueco
    comparar      247      1
    presentar     225      1
    enumerar       63      0
    cantidad       16      0

Cuando falla la búsqueda de imágenes, esas escenas **están obligadas a salirse de su función**.
Es lo que produce cosas como `P04 -> R46`, que convierte una secuencia en un estímulo-respuesta.

## Los huecos son OBLIGATORIOS, por decisión de John (27-10-2026)

**Las doce llevan hueco de imagen** —diecisiete en total—, todos con **`required: true`**. Se
propusieron opcionales y John decidió lo contrario con la consecuencia delante; queda escrito
aquí y en la cabecera de los dos motores.

**Qué cambia, exactamente.** `local-catalog.ts:78` cuenta como `requiredSlots` sólo los
obligatorios, y `candidatasParaReeleccion` reparte por ese número. Con `true`, **estas doce no
estarán disponibles en la re-elección cuando la búsqueda de imágenes vuelva vacía** — que es
justo la situación que motivó la tanda. A cambio, cuando sí hay imágenes son de las primeras
candidatas, porque `candidatasParaReeleccion` prefiere a las que aprovechan más.

**Lo que NO cambia, y está comprobado:** `required` no se usa en ningún sitio para impedir un
render. `demo.ts:596` deja los huecos vacíos a propósito y lo anota. Así que las doce **siguen
sosteniéndose con los huecos vacíos**, y el vídeo de prueba lo enseña.

Si más adelante se quiere recuperar la disponibilidad sin imágenes, basta con cambiar
`required` a `false` en el índice: el motor no hay que tocarlo.

## Cómo está hecho el hueco

    con foto      la colocan, con su deriva y su zoom dentro del marco
    sin foto      dibujan LO DE SIEMPRE, no un marco vacío

La mecánica es la de las ranuras de icono, no la de `slotCard`. `slotCard` —el de r49-r68— pinta
una tarjeta de papel gris claro cuando no hay imagen: en una plantilla de foto eso es la
composición, pero en una de diagrama es un agujero que se come la escena. Aquí cada hueco lleva
su `deSiempre`, que es exactamente la geometría que la plantilla pintaba antes, así que **una
escena sin imágenes sale idéntica a la versión aprobada**.

Las diecisiete ranuras de imagen y las veintitrés de icono están **todas conectadas**: se
comprobó una a una que su `bindingKey` es la clave que usa el motor. Ahí apareció un fallo real —
R72 declaraba un icono `sujeto` que el motor no dibujaba, que es el mismo defecto mudo que
tuvieron R26 y R48 y que no se detectó en días. Ahora el icono viaja con el nivel que cae.

    R69 autor · R70 escena · R71 escena · R72 asunto · R73 concedido, giro · R74 escena
    R75 escena · R76 foto1, foto2 · R77 escena · R78 ladoA, ladoB · R79 antes, despues
    R80 pide, rechaza

Donde más pesa es en **R79**: un antes y un después piden fotografía más que ninguna, y con los
dos huecos vacíos sigue funcionando — que es justo lo que R50 no puede hacer, porque exige dos.

---

# Las doce

Para cada una: **para qué** es la descripción que leerá Jev al elegir; **se dibuja** es lo fijo;
**escribe el director** es el único texto que cambia; **iconos** son ranuras opcionales.

---

## R69 · La cita que avanza

- **para qué:** Mostrar una frase citada que se va revelando por partes, con una parte encendida
  y el resto en penumbra, y quién la dijo.
- **se dibuja:** la cita completa en cuatro líneas sobre una placa, tres apagadas y una
  encendida; comillas grandes de apertura; una línea de atribución al pie.
- **escribe el director:** `title` las cuatro líneas de la cita (≤40 cada una) · `labels[0]` quién
  lo dijo · `caption` opcional, el contexto.
- **iconos:** 1 — `voz`, junto a la atribución.
- **movimiento:** la línea encendida sube un pelo y gana peso; las otras se quedan quietas.
- **por qué existe:** el vídeo abre con cuatro trozos de la misma cita y el catálogo no tiene
  nada para eso. P35 es un documento con foto, no una frase dicha.
- **cuál es el riesgo:** el tope de repetición es 2, así que cuatro trozos no caben en una sola
  plantilla. Por eso va con R70.

## R70 · El remate de la cita

- **para qué:** Cerrar una cita con su última parte sola, grande y centrada, cuando esa parte es
  el golpe.
- **se dibuja:** una sola línea, mucho mayor, centrada, con el resto de la cita reducido arriba
  en una sola línea tenue.
- **escribe el director:** `title` el remate (≤30, 1 línea) · `labels[0]` la cita previa resumida
  · `caption` opcional.
- **iconos:** ninguno.
- **movimiento:** entra con una pausa deliberada, sin rebote; el texto tenue de arriba se apaga
  un poco más al entrar el remate.
- **por qué existe:** «Y cuando todos sean super… nadie va a ser.» El remate necesita aire y
  tamaño, y la plantilla de la cita que avanza no se lo da.

## R71 · Subir a todos borra la diferencia

- **para qué:** Mostrar que igualar a todos hacia arriba elimina lo que distinguía a unos pocos:
  el nivel sube y la distancia desaparece.
- **se dibuja:** una fila de figuras bajas y dos altas; el suelo sube hasta la altura de las
  altas y todas quedan iguales; la línea que marcaba la diferencia se desvanece.
- **escribe el director:** `title` (2 líneas, ≤55) · `labels[0]` el antes · `labels[1]` el después
  · `caption` opcional.
- **iconos:** 1 — `sujeto`, lo que se iguala.
- **movimiento:** el suelo sube una vez, sin rebotar; al igualarse, el contorno de las dos altas
  pierde su acento y pasa a gris.
- **por qué existe:** «vendérsela a todos para quitarle a los super lo que los hacía especiales».
  R44 son dos fuerzas y R63 una proporción; esto es una nivelación.

## R72 · Lo que destacaba se vuelve el suelo

- **para qué:** Mostrar que algo excepcional pasa a ser lo normal: lo que era el techo queda
  como punto de partida.
- **se dibuja:** dos líneas horizontales rotuladas, techo y suelo; la de arriba baja hasta la
  posición de la de abajo y se queda ahí, rotulada ahora como suelo.
- **escribe el director:** `title` (2 líneas, ≤55) · `labels[0]` lo que era el techo ·
  `labels[1]` lo que es ahora · `caption` opcional.
- **iconos:** 1 — `sujeto`.
- **movimiento:** la línea baja con una sola caída y aterriza sin rebote; al tocar, un destello
  corto y el rótulo cambia de lado.
- **por qué existe:** es la tesis del vídeo y aparece dos veces («deja de destacar y se vuelve el
  suelo», «ahora todos somos super»). R37 es un intercambio de prioridades, no un nivel que cae.

## R73 · La concesión antes del giro

- **para qué:** Conceder que lo contrario es cierto y seguir: se reconoce el lado bueno, se deja
  en su sitio, y la frase gira hacia el pero.
- **se dibuja:** dos bloques desiguales, el de la concesión pequeño y completo con una marca de
  visto, y el del giro mayor, abierto, con el acento; entre ambos un «pero» pequeño.
- **escribe el director:** `title` (2 líneas, ≤55) · `labels[0]` lo que se concede ·
  `labels[1]` el giro · `caption` opcional.
- **iconos:** 2 — `concedido` y `giro`.
- **movimiento:** el bloque pequeño entra y se asienta; el grande entra después y empuja
  ligeramente al pequeño, sin taparlo.
- **por qué existe:** «Y está bien, no digo que no. Pero…» Es de lo más común del género.
  R29 es una regla con su excepción; aquí no hay regla, hay una cesión retórica.

## R74 · Todos iguales

- **para qué:** Mostrar que varias cosas que deberían distinguirse han quedado idénticas: la
  misma forma repetida sin ninguna que sobresalga.
- **se dibuja:** una rejilla de teselas idénticas, todas del mismo gris, con el mismo contorno y
  el mismo icono repetido; ninguna con acento.
- **escribe el director:** `title` (2 líneas, ≤55) · `labels` hasta 3 rótulos de lo que se repite
  · `caption` opcional.
- **iconos:** 1 — `repetido`, el mismo en todas las teselas.
- **movimiento:** las teselas entran a la vez, no escalonadas —la simultaneidad es el mensaje—;
  un barrido tenue las recorre sin destacar ninguna.
- **por qué existe:** «las mismas voces, las mismas estéticas, los mismos formatos». Es lo
  contrario de R56, que cuelga una que se sale de la norma.

## R75 · La lista que crece y remata

- **para qué:** Enumerar cosas que se van sumando, donde la última es la más fuerte y cierra.
- **se dibuja:** de tres a cinco filas que entran una a una, cada una un poco más ancha; la
  última con el acento y un «y además» pequeño delante.
- **escribe el director:** `title` (2 líneas, ≤55) · `labels` de 3 a 5 (≤22 cada uno) ·
  `caption` opcional.
- **iconos:** hasta 5 — `paso1`..`paso5`, uno por fila.
- **movimiento:** entran escalonadas con un retardo creciente; la última llega con un golpe más
  marcado y se queda sola encendida un instante.
- **por qué existe:** «El guión con IA. La edición con IA. Y es más, ¡esta voz es IA!» Es la que
  mejor encaja de toda la tanda.

## R76 · Varios de lo mismo, con icono

- **para qué:** Enumerar de tres a seis cosas del mismo rango, cada una con su icono y su
  rótulo, sin que ninguna destaque sobre las demás.
- **se dibuja:** de tres a seis teselas en rejilla —el número lo decide cuántos rótulos escriba
  el director—, cada una con su hueco de icono arriba y su rótulo debajo.
- **escribe el director:** `title` (2 líneas, ≤55) · `labels` de 3 a 6 (≤18 cada uno) ·
  `caption` opcional.
- **iconos:** hasta 6 — `cosa1`..`cosa6`.
- **movimiento:** entran en dos oleadas, no todas a la vez ni una a una; un pulso recorre la
  rejilla al final.
- **por qué existe:** `enumerar` tiene **cero** variantes sin hueco y es la función peor servida
  (22,2 % de escenas bajo 0,30 de confianza). Y el vídeo pide **cinco** —diseñar, editar,
  programar, escribir y más—, así que el número **tiene que ser variable**: fijarlo en tres
  dejaría esa escena fuera. R05, R13 y R16 son de tres y además exigen foto.

## R77 · Cerrar volviendo a la apertura

- **para qué:** Cerrar confirmando lo que se dijo al principio: se recupera la frase inicial y
  se le da la razón.
- **se dibuja:** la frase de apertura reducida arriba, dentro de un marco tenue, y debajo la
  confirmación en grande; un arco fino que sube de la segunda a la primera.
- **escribe el director:** `title` la confirmación (2 líneas, ≤50) · `labels[0]` la frase de
  apertura · `caption` opcional.
- **iconos:** ninguno.
- **movimiento:** el arco se dibuja de abajo arriba una sola vez; al llegar, la frase de arriba
  se enciende.
- **por qué existe:** «Quizás Síndrome tenía razón.» R64 cierra **corrigiendo** lo dicho; esto
  cierra **confirmándolo**, y además es el cierre de bucle que usa medio género.

## R78 · Rasgo por rasgo

- **para qué:** Comparar dos opciones atributo por atributo, marcando cuál cumple cada uno.
- **se dibuja:** dos columnas con cabecera y de tres a cinco filas de rasgos; en cada fila, una
  marca llena en la columna que lo cumple y un hueco en la otra.
- **escribe el director:** `title` (2 líneas, ≤55) · `labels[0..1]` las dos cabeceras ·
  `labels[2..6]` los rasgos (≤20) · `caption` opcional.
- **iconos:** 2 — `ladoA` y `ladoB`, en las cabeceras.
- **movimiento:** las filas se resuelven de arriba abajo, una marca tras otra; al acabar, la
  columna con más marcas gana el acento.
- **por qué existe:** `comparar` tiene 247 usos y **una sola** variante sin hueco. R03 y R17
  dicen que dos cosas son distintas; ninguna dice **en qué**.

## R79 · Antes y después dibujado

- **para qué:** Comparar el antes y el después del mismo asunto cuando no hay fotografía de
  ninguno de los dos estados.
- **se dibuja:** la misma forma esquemática dos veces, a izquierda y derecha, con una diferencia
  clara entre ambas; una flecha corta entre ellas y dos rótulos al pie.
- **escribe el director:** `title` (2 líneas, ≤55) · `labels[0]` el antes · `labels[1]` el
  después · `caption` opcional.
- **iconos:** 2 — `antes` y `despues`, y si sólo se da uno se usa el mismo en los dos lados.
- **movimiento:** la flecha barre de izquierda a derecha y, al pasar, el lado derecho adopta su
  estado; el izquierdo baja a gris.
- **por qué existe:** R50 hace esto pero **exige dos fotografías**. Sin ellas, estas escenas
  acaban en una plantilla de otra función.

## R80 · El rechazo que lo origina todo

**Sustituye a una plantilla de proporción que se propuso aquí y no se sostenía.** Aquella
dibujaba un campo de puntos con la cifra del rótulo mandando cuántos se marcan. El problema no
era el dibujo: era que servía a `cantidad`, **la función menos usada de todo el catálogo** —16 de
1.388 escenas, un 1,2 %—, y que los guiones de este género a menudo **no dicen ni una cifra**. El
vídeo del que salió esta tanda no tiene ninguna, así que el mecanismo se quedaba sin nada de lo
que tirar. En su lugar va el movimiento que ese vídeo sí pedía y que se había tapado con un
apaño: «Mr. Increíble lo rechazó» se mapeó a R65, que es una cadena que se detiene, y no es lo
mismo.

- **para qué:** Mostrar que uno se acerca y el otro le cierra la puerta, y que de esa negativa
  sale todo lo que viene después.
- **se dibuja:** a la izquierda quien se ofrece; a la derecha, mayor, quien rechaza; entre ambos
  una barrera vertical con su aspa. De la barrera cae una línea hacia la consecuencia.
- **escribe el director:** `title` (2 líneas, ≤55) · `labels[0]` quien pide · `labels[1]` quien
  rechaza · `labels[2]` lo que sale de ahí · `caption` opcional.
- **iconos:** 2 — `pide` y `rechaza`.
- **movimiento:** la flecha avanza, **choca con la barrera y rebota** —el rebote es la historia
  contada sin una palabra—, la barrera destella al golpe y el aspa aparece; después cae la línea
  hacia abajo.
- **por qué existe:** una negativa entre dos partes que se vuelve el origen de lo que sigue no la
  cubre nada. No es R65 (una cadena que funcionaba y se para) ni R33 (muchos entrando por un
  único punto): aquí hay **dos partes**, y el rechazo es el principio, no el final.

---

## Reparto por función, antes y después

    funcion      sin hueco AHORA  ->  con la tanda 004
    comparar            1                    5     (R71, R72, R73, R78, R79)
    enumerar            0                    3     (R74, R75, R76)
    presentar           1                    3     (R69, R70)
    concepto            4                    5     (R77)
    cantidad            0                    1     (R80)

## Lo que cumplen, por escrito

- **Ninguna declara `values`** — `local-catalog.ts:71` descarta del catálogo a quien lo haga.
- Texto sólo en `title`, `labels` y `caption`. Una clave que Cipher no escriba saldría con las
  palabras del ejemplo.
- **Sin objetos fijos**: ni foto ni dibujo concreto, para que valgan en cualquier tema.
- Las cifras **nunca** las escribe el motor: van en el rótulo y el dibujo las obedece.
- Grises fríos neutros. Teñirlos hacia el acento da pardo con el naranja y oliva con el amarillo;
  es el aviso que ya lleva escrito el motor de `r29-r48`.
- El acento manda en todo el dibujo, no sólo en el título, así que son recoloreables.
- Duran de 1 a 15 s, 1080x1920 a 30 fps, familia R (`scenes[0].duration`).

## Dos paquetes de seis

`r69-r74` y `r75-r80`. Separados a propósito: las plantillas de un paquete comparten un solo
`scene.js` y la puerta de Cipher es todo o nada, así que partirlas impide que un fallo en unas
deje sin Visuales a las otras. Seis y seis, y no doce de una, por eso mismo; y no cuatro paquetes
de tres porque cada paquete es un punto más que puede fallar y tumbar el catálogo entero.

## Lo que falta decidir antes de dibujar

1. ¿Sobra alguna? R71 y R72 son parientes —una iguala por arriba, la otra hunde el techo— y
   podrían ser una sola si te parecen lo mismo.
2. R69 y R70 sólo tienen sentido juntas. Si la cita en fragmentos no te convence como recurso,
   caen las dos y quedan diez.
3. R76 con número variable de 3 a 6 es más trabajo que fijarlo en cuatro. El vídeo pide cinco,
   así que yo lo haría variable, pero es una decisión de coste.
