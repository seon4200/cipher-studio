# Tanda 002 · R49–R58

Diez plantillas **con hueco de imagen** para Cipher (familia R, 1080×1920 a 30 fps, de 1 a 15 s).
**Estado: validada e INSTALADA**, dentro de la versión activa (80 plantillas en total).
Para deshacerlo: `node scripts/instalar-tanda-plantillas.cjs --revertir`.

## De dónde salen

Las veinte de la tanda 001 son plantillas de **idea** —una regla, un cuello de botella, dos
fuerzas tirando— y por eso no llevan hueco: de una idea no hay fotografía. Éstas son lo
contrario: existen para colocar una imagen real que el director encuentre, y toda su composición
gira alrededor del hueco.

    R49  una imagen a toda página      presentar lo que la frase nombra
    R50  antes y después               comparar dos momentos del mismo asunto
    R51  tres casos en fila            enumerar tres ejemplos de lo mismo
    R52  imagen y bloque al lado       pegar una afirmación a la escena que la ilustra
    R53  una principal y dos apoyos    un asunto con dos detalles
    R54  barras que suben              algo que venía creciendo
    R55  barras que caen               algo que se vino abajo
    R56  una se sale de la norma       un caso que no encaja entre muchos parecidos
    R57  dos opciones comparadas       dos caminos que no pesan igual
    R58  la tendencia sobre la escena  una serie pegada al sitio donde pasa

## Dos paquetes, no uno

`r49-r53` y `r54-r58` son paquetes separados **a propósito**. Las plantillas de un paquete
comparten un solo `scene.js`, y la puerta de Cipher es todo o nada: separarlas impide que un
fallo en unas deje sin Visuales a las otras.

## Las barras son una FORMA, no una cantidad

Las alturas están fijadas en el diseño y el director no las escribe. **No hay ni una cifra
impresa, y ninguna declara `values`**: `local-catalog.ts:71` descarta del catálogo a quien lo
declare, así que una plantilla de barras «de verdad» nacería muerta. Lo que se separa es:

    la CANTIDAD   la da un dato que aquí no existe        → fuera
    la FORMA      sube, cae, una destaca, dos no empatan  → eso sí lo dice una frase

## Lo demás que cumplen

- **Texto:** `title` (2 líneas, ≤55), `labels` (≤18) y `caption` (≤70). Nada más; una clave de
  texto que Cipher no escriba saldría con las palabras del ejemplo.
- **Huecos:** veinte, todos `photo`. Ningún `cutout` — exigen PNG transparente y los bancos dan
  fotos con fondo.
- **Con el hueco vacío se sostienen.** Cipher pinta el hueco transparente, así que el marco lo
  dibuja la plantilla. Comprobado renderizando las diez sin imágenes.
- **La foto se mueve dentro del marco** (`DERIVA`: deriva y zoom a lo largo de la escena), como
  en `r01-r28`. Allí se mueve la capa entera; aquí sólo la imagen, porque el marco está atado a
  las guías y las flechas y si se desplazara dejarían de apuntarle.
- **El acento manda en todo el dibujo**, no sólo en el título: `renderAt` fija `ACC` desde el
  `accent` del preset, así que son recoloreables.
- **Grises fríos neutros.** Teñirlos hacia el acento sobre negro da pardo con el naranja y oliva
  con el amarillo. Es el mismo aviso que lleva escrito el motor de `r29-r48`.

## `required: true` en los huecos

Aunque la regla escrita pedía `false`. Medido: `requiredSlots` sólo se usa en
`candidatasParaReeleccion` (`orchestrator.ts:162`), que escoge las que aprovechan **más**
imágenes; con `false` las diez contarían como «no necesito ninguna» y quedarían relegadas justo
cuando sí las hay. Quien decide cuántas se piden es `imageSlots.length`, no este campo.

## Validar

    node scripts/validar-tanda-plantillas.cjs plantillas/tanda-002

Diez plantillas, 0 errores, 0 avisos; cuarenta renders con el código de producción (vacío 3 s,
lleno 3 s, 1,33 s y 6 s).
