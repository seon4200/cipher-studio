# Tanda 003 · R59–R68

Diez plantillas para Cipher (familia R, 1080×1920 a 30 fps, de 1 a 15 s), con hueco de imagen y
ranuras de icono. **Estado: validada e INSTALADA** como `2026-10-26.3` (80 plantillas en total).
Para deshacerlo: `node scripts/instalar-tanda-plantillas.cjs --revertir`.

## De dónde salen — y por qué no del dato

No de una corazonada. Se transcribieron **seis vídeos de referencia del género** —llave
dinamométrica, aspirina en un infarto, fecundación, el atasco en la salida de emergencia, los
mosquitos con favoritos, los agentes de YouTube— y se buscó qué **movimientos de guion**
repiten; luego se leyeron las setenta descripciones del catálogo una por una para ver cuáles no
estaban servidos.

Antes se intentó sacarlo del registro: **1.375 escenas reales decididas por Jev** en 83
proyectos, de las que 200 se resolvieron con confianza bajo 0,30. Agrupadas por tema **no dan
señal** (18 % mal servidas entre las concretas, 14 % entre las abstractas). La razón es
interesante y conviene recordarla: **el director nunca llegó a pedir estos movimientos porque no
existía plantilla**, así que no aparecen en el registro. Para esto los vídeos de referencia
valen y el dato no.

    R59  la analogía cotidiana      4 de 6: «como tumbar una caja llena de libros»
    R60  el desmentido              4 de 6: «no lleva pilas ni chips»
    R61  el experimento             170 soldados y una puerta de 75 cm
    R62  dos hipótesis en pie       gemelos frente a bacterias, sin resolver
    R63  proporción desigual        «de cientos de millones, sólo unos cientos»
    R64  el matiz final             «no te saca antes, te saca de pie»
    R65  el bloqueo                 la aspirina taponando la COX-1
    R66  la onda que se propaga     el calcio cruzando el óvulo
    R67  el inventario con función  «once agentes, cada uno hace un solo trabajo»
    R68  probaron varias, una falló «tres sitios: en dos mejor, en el tercero peor»

**R65 no es R33.** R33 es un cuello de botella —muchos entrando por un sitio—; aquí la cadena
iba bien y algo se interpuso, así que lo de detrás se queda apagado.

## La cifra va en el rótulo, y el dibujo la obedece

Un campo de puntos está contando algo y sin cifra no se entiende. Pero el motor **no puede
escribir números**: un texto que Cipher no escribe sale con las palabras del ejemplo. La salida
es al revés — la cifra va en el **rótulo**, que sí escribe el director, y el dibujo la lee
(`cifraDe`). Si el rótulo dice «SOLO 7 LLEGAN», se marcan siete puntos. Así el número y lo que
se ve no pueden contradecirse.

Vale para R61 (la muestra del estudio) y R63 (la proporción).

## Las ranuras de icono

Trece, con el mismo catálogo de lucide que `r29-r48` (1.555 iconos): los cuatro eslabones y el
freno de R65, las dos piezas de R67, los tres datos del estudio de R61 y los tres pares de R59
—donde va **el mismo icono a los dos lados**, que es la analogía dicha sin una palabra—.

Son opcionales: sin icono se dibuja lo de siempre y la escena no cambia.

En R67 las piezas **dejaron de ser fotos**: de «lo que hace cada pieza» no hay fotografía. Al
convertir un hueco en ranura hay que quitarlo **también del preset**, no sólo del índice; si no,
el validador da `IMAGEN_SIN_HUECO` y en producción saldría la foto del ejemplo.

## Una trampa aritmética que costó un render colgado

Repartir N marcados en una rejilla con `z = (z * 61 + 29) % n` **no termina**: esa sucesión sólo
recorre todos los índices si `a - 1` es divisible por los factores primos de `n`, y con n = 84
(12 × 7) no lo es. Al pedirle 64 marcados el bucle daba vueltas para siempre. Se baraja la lista
entera y se cortan los primeros, que acaba siempre.

## Lo demás

Texto sólo en `title`, `labels` y `caption`; veinte huecos `photo`, ninguno `cutout`; las diez se
sostienen con los huecos vacíos; la foto deriva y hace zoom dentro de su marco; el acento manda
en todo el dibujo; grises fríos neutros; y ninguna declara `values`.

## Validar

    node scripts/validar-tanda-plantillas.cjs plantillas/tanda-003

Diez plantillas, 0 errores, 0 avisos; cuarenta renders con el código de producción.
