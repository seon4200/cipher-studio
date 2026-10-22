# Punto 3 — Cómo se decide qué fuente usa cada escena, contado simple (22-10-2026)

## La idea en una frase

Cada frase del guion es UNA escena, cada escena la cubre UNA sola fuente (original, stock o
visuales), y los porcentajes que pones en "Mix del montaje" se cumplen repartiendo FRASES entre
fuentes — no cortando cada frase en trocitos, que era lo que hacía que el montaje se sintiera
"mal logrado" (cada frase con dos o tres personalidades visuales).

## Qué ofrece cada fuente, escena por escena

Antes de repartir nada, Cipher pregunta a cada fuente "¿tú qué tienes para ESTA escena?":

- **Original**: tiene algo solo si el director encontró el momento del vídeo original donde se
  habla DE LO MISMO (`sourceMatches`). Si dijo −1 ("el original no trata esto"), el original no
  ofrece nada para esa escena — y eso es correcto, no un fallo: impide poner tu vídeo donde no
  viene a cuento.
- **Stock**: tiene algo solo si el pase de stock dejó un clip YA VERIFICADO (mirado fotograma a
  fotograma) exactamente en ese segundo. Sin verificador no hay stock en absoluto.
- **Visuales**: tiene algo solo si hay un clip renderizado y firmado (plantilla elegida por Jev,
  con su render y su hash). Dentro del visual, si no hubo foto verificada ≥8/10, la ranura lleva
  un ICONO del tema — nunca un marco vacío.

## Cómo se reparte

1. Se mira TODO el vídeo antes de repartir la primera escena (cuánto puede dar cada fuente de
   aquí al final). Esto evita un fallo medido: con stock escaso, las primeras escenas con stock
   se las llevaba Visuales y al stock le quedaban migajas (10,9 % colocado habiendo para 31 %).
2. En cada escena solo entran al reparto las fuentes QUE TIENEN material para ella; una fuente
   sin material pesa cero y su cuota pasa sola a las demás. **Esto ES el orden de respaldo que
   pediste**: si el stock falla en una escena, la cubren visuales u original; si visuales no
   tiene, la cubre el original; y al revés.
3. La cuota pendiente se descuenta por lo USADO de verdad, así el porcentaje global queda lo más
   cerca posible de lo pedido aunque una fuente flojee a mitad del vídeo.
4. Una frase solo se parte entre dos fuentes si cada trozo llega a 6 segundos (frases larguísimas);
   ningún trozo baja de 2 segundos.

## "Que ningún segmento quede vacío"

Se cumple con dos piezas, y conviene entender cuál actúa cuándo:

- **Dentro de una escena cubierta por visuales**: si no hubo imagen verificada, va icono del
  tema (regla de siempre: mejor sin imagen que con una equivocada; mejor icono que hueco).
- **Si ni aun redistribuyendo se puede cubrir todo el vídeo** (por ejemplo, mezcla
  original+stock sin visuales, y una escena donde el original dijo −1 y el stock no aprobó
  nada): Cipher NO construye un timeline con huecos ni rellena con material que no concuerda —
  dice "Faltan N segundos" y no toca nada. El remedio honesto es subir el porcentaje de
  Visuales, que es la única fuente que nunca se queda sin material (siempre hay plantilla, y
  siempre hay icono).

Rellenar esos huecos "con lo que sea" violaría tu regla de concordancia al 100 %: un clip del
original donde el director dijo "esto el original no lo trata" es exactamente la imagen
equivocada que no queremos.

## Dónde vive cada pieza (para el que programe)

- Reparto y redistribución: `src/shared/local-mix.ts` (`planLocalMix`; pasada previa, pesos a
  cero sin material, descuento por usado, MIN_PLACEMENT 2 s, MIN_SPLIT 6 s).
- Qué ofrece cada fuente: `src/main/visuals/mix-project.ts` (original ← `sourceMatches`/−1;
  stock ← clip verificado en el segundo exacto; visuales ← render firmado).
- El "Faltan N segundos": `mix-project.ts` (pendingFrames → no se toca el timeline).
- Icono en vez de hueco: `src/main/visuals/icono-png.ts` + ranuras de icono de las plantillas.
