# Gráficos: forma, medida y tipografía — aprobado el 23/10/2026

**Estado: diseño cerrado y aprobado por John, PENDIENTE de implementar en el motor.**
Lo que hay hoy es una muestra ejecutable, no código de producción:
`scripts/muestra-graficos-formas.cjs`.

Este documento existe para que quien lo implemente no tenga que volver a decidir nada de esto.

---

## Qué es un «gráfico» a partir de ahora

Un **contenedor con una imagen real descargada, más el dato encima**, compuesto sobre un clip
de **stock**. No es un rótulo inferior plano y no se genera sobre la marcha: sale de un
repertorio de composiciones fijas donde solo cambian las palabras, las cifras y la imagen.

Va **solo sobre stock**, no sobre todos los clips. La razón la dio John: el clip de stock es
genérico y el gráfico es lo que le aporta precisión.

Lo que llena la pantalla entera —collage, motion graphics— es **VISUALES**, no gráficos. Son
dos cosas distintas y no se mezclan.

---

## Las tres reglas que se cerraron este día

### 1 · La forma de la imagen no es siempre un círculo

Hay **diez trazos de recorte** en `trazo`, y cada composición usa el suyo:

| trazo | qué es |
|---|---|
| `circulo` | el de siempre |
| `cuadro` | cuadrado de esquinas redondeadas |
| `hexa` | hexágono |
| `rombo` | cuadrado girado 45° |
| `retrato` | rectángulo vertical |
| `esquina` | rectángulo con una esquina cortada en diagonal |
| `blob` | contorno orgánico irregular |
| `pildora` | horizontal de extremos redondos |
| `tira` | banda ancha y baja |
| `arco` | recto abajo, semicírculo arriba |

Todos comparten la misma firma `(ctx, x, y, s)`, así que una composición puede cambiar de
forma sin tocar nada más. El marco crema y el contorno los pone `foto()`, no el trazo.

### 2 · Encima de la imagen va algo más que el anillo

Seis piezas, todas con el mismo patrón `(…, p, color)` donde `p` es el avance de 0 a 1:

- `corchetes` — escuadras de encuadre en las cuatro esquinas
- `insignia` — chapa redonda con un número o un símbolo
- `cinta` — pastilla de título, **se mide sola al texto**
- `pestana` — etiqueta en punta de flecha, a izquierda o derecha
- `pie` — pastilla pegada al borde inferior de la foto
- `marcas` — marcas de escala alrededor del borde

### 3 · Cada entrada dura 3 segundos y el orden varía

`POR = 3.0`. Dentro de esos 3 s el orden **no es siempre el mismo**: unas veces entra primero
la foto, otras primero el dato, otras a la vez, otras encadenadas (foto → foto). Es lo que
evita que una tira de gráficos parezca la misma plantilla repetida.

Los tiempos se escriben con `tr(t, desde, hasta)` sobre el tiempo local del clip, así que
mover una entrada es cambiar dos números.

---

## La tipografía NO lleva color

**Toda letra va en crema (`CREMA`) con su contorno de tinta.** El color baja a un subrayado
fino debajo de la cifra, que es lo que hace `cifra()`.

El color solo pinta **barras, anillos, chapas, cintas y marcas**. Nunca una letra.

Esto vino de un «los colores no me gustan nada» repetido tras cinco rondas de paleta: el
problema no era la paleta, era que el color estaba en la tipografía.

La paleta en sí (`TURQ`, `AMBAR`, `NAR`, `AZUL`, `ROJO`, `VIOL`) **sigue aparcada a propósito**
hasta el final. Son seis constantes en una línea; cambiarlas no toca ninguna composición.

### El contorno negro tiene una excepción que importa

`T()` acepta `g = 0` y entonces **no dibuja contorno**. Es obligatorio usarlo para el texto que
va dentro de una pastilla clara: ahí el texto ya es oscuro sobre fondo claro y el contorno
engorda las letras pequeñas hasta volverlas ilegibles.

Cuidado con la trampa: `g || <defecto>` **ignora el cero**. Tiene que ser `if (g !== 0)`.

---

## La medida: la banda, y cómo se comprueba

```js
const BANDA = { x0: 110, x1: 970, y0: 1300, y1: 1800 }   // 860 x 500 px = 20,7 % del cuadro
```

`medir()` dibuja el **fotograma final** de cada composición sobre un canvas transparente y
recorre el canal alfa para sacar la caja real que ocupan los píxeles pintados. Después compara
esa caja con `BANDA`. No es una estimación: es el pixel que se ve.

Medida de las ocho composiciones aprobadas:

```
OK  hexagono          801 x 429 px   16,6 %
OK  rombo             744 x 375 px   13,5 %
OK  retrato           720 x 372 px   12,9 %
OK  esquina cortada   594 x 360 px   10,3 %
OK  blob              661 x 415 px   13,2 %
OK  pildora           421 x 427 px    8,7 %
OK  dos cuadros       777 x 416 px   15,6 %
OK  tira ancha        613 x 445 px   13,2 %
```

**En la primera pasada cinco se salían** y se vieron solo porque la medida las delató: el
hexágono asomaba 48 px por encima de la banda y el anillo del `blob` se iba 8 px por la
izquierda. A ojo, sobre un clip oscuro, ninguna de las dos se nota hasta que el vídeo está
montado.

Esa es la razón de ser de la medida y **tiene que sobrevivir al puerto al motor**: una
composición nueva no entra en el repertorio sin pasarla.

### Cómo se usa

```bash
node scripts/muestra-graficos-formas.cjs <salida> <foto-a.jpg> <foto-b.jpg> <stock.mp4>
```

- sin más opciones: imprime la tabla, escribe `medida.json` y renderiza `formas.mp4`
- `--solo-medir`: solo la tabla, sin render (instantáneo)
- `--banda`: dibuja el rectángulo rojo de la banda encima del vídeo

---

## Lo que falta para que esto llegue al vídeo

**El bloqueo de fondo sigue en pie y no lo toca este documento:** los gráficos no llegan hoy a
la exportación. `graphicMovHash` se escribe en `main.tsx` y no lo lee nadie, y el manejador de
exportación filtra `c.type !== 'graphic'` en sus tres sitios sin ningún paso de composición.
Mientras eso no se arregle, este repertorio no se ve en un vídeo exportado por bonito que sea.

Orden razonable cuando se retome:

1. Arreglar que los gráficos lleguen a la exportación (es la deuda de `docs/deuda-graficos.md`).
2. Portar las diez formas, las seis piezas de encima y `cifra()` al motor de plantillas.
3. Llevarse `medir()` como validación: ninguna composición entra sin dar OK contra la banda.
4. Decidir la paleta, al final, cambiando seis constantes.
