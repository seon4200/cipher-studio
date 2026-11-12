# Estilo «Tablero» para Visuales — plan por fases

Estado (12-11-2026, 23:05): **fases 1, 2 y 3 hechas y la búsqueda de la fase 4, sin commit.**
Pedido por John tras aprobar las pruebas de Fujimori y Tesla (`C:\graphify\prueba-plantilla-simple\`).

- Código: `src/main/visuals/tablero.ts` (el estilo), `tablero-motor.ts` (el dibujante, como texto),
  tres inserciones en `orchestrator.ts`, la etiqueta en `mix-project.ts` y el selector en `main.tsx`.
- Pruebas: `node --test tests/tablero.cjs` (7). Incluye la pasada entera con director y Jev de mentira
  y la biblioteca real: con Tablero las selecciones apuntan a `clips-tablero/`; sin el campo, nada cambia.
- Probado con un vídeo real sin red: los 55 visuales del proyecto de Fujimori redibujados (183 s) y
  el `buildLocalMix` de verdad los acepta: montaje completo, 0 fotogramas pendientes.
- **Sin probar:** una pasada real dentro de la app (con director, búsqueda y verificador de verdad), el
  selector con los ojos, y el export con subtítulos.
- Respaldo de los tres ficheros de antes: `scratchpad/respaldo-antes-tablero` de la sesión 45d61711.

## Qué es

Un segundo estilo dentro de **Visuales**. En vez de una plantilla distinta por escena, todo el vídeo
comparte un tablero oscuro: fotos clavadas con alfiler, un hilo rojo de una a otra, y la cámara viaja
por el hilo y hace zoom en la pieza que toca. La frase va arriba con la letra de siempre.

## Lo que NO cambia

- Las plantillas R y P, su código y su catálogo instalado. No se borra ni se edita nada.
- Motion, stock, original, el montaje, los subtítulos y el export.
- La búsqueda y verificación de fotos: el tablero usa las mismas fotos que hoy consigue Visuales.
- Con el selector en «Plantillas» (valor de entrada), Cipher se comporta exactamente como hoy.

## Reglas de John que el estilo debe cumplir

1. Cada pieza lleva **imagen e icono juntos**; el icono es apoyo (pegatina en la esquina).
2. La foto no ocupa toda la pantalla (en las pruebas, ~45-50 % del ancho).
3. Más imágenes por vídeo que con las plantillas.
4. Márgenes de plataforma: nada importante bajo los 170 px de arriba ni en los 420 px de abajo.
5. La pieza está entera a los 0,5 s de empezar su clip (hoy una plantilla se ve a medio armar).

## Por dónde entra en el código (visto, no tocado)

- `src/main/visuals/orchestrator.ts`, `directVisualsFromProject`: por cada escena escribe
  `scenes/<escena>.json` (frase, fotos, iconos, rótulos) y llama a `renderOne(...)` (línea ~1160),
  que deja `clips/<escena>.mp4`. Luego apunta el clip en `visualsSelections`.
- `src/main/visuals/mix-project.ts` (línea ~166) lee `visualsSelections` y recorta cada clip a su hueco.
- Motion ya tiene un selector de estilo que sirve de modelo: `motionEstilo` (`'objetos' | 'mapa' | 'auto'`)
  en `main.tsx`, `preload/types.d.ts` e `index.ts`.

**Idea central:** el tablero sólo sustituye al dibujante. Todo lo anterior (director, Jev, fotos,
verificación) corre igual; al final, si el estilo es Tablero, los clips se dibujan con el motor del
tablero a partir de los mismos `scenes/*.json`. El montaje no se entera.

## Fases

Una a la vez; cada una termina con una comprobación y con el OK de John antes de la siguiente.
Sin commit hasta que John lo apruebe. `npx tsc --noEmit` tras cada cambio.

### Fase 1 — El motor, fuera de la app
- Pasar `tablero.cjs` de la prueba a un módulo propio (`src/main/visuals/tablero/`), sin tocar nada existente.
- Entrada: la lista de escenas con sus `scenes/*.json`. Salida: un mp4 por escena, a la duración de la escena.
- Pegatina de icono en todas las piezas que tengan icono; foto webp/avif convertida antes de dibujar.
- **Comprobación:** un test que rehace el vídeo de Fujimori desde sus ficheros guardados y da los 25 clips
  con la duración exacta; hoja de fotogramas para que John la mire.

### Fase 2 — Enchufarlo al final de la pasada de Visuales
- Opción nueva `estiloVisuales: 'plantillas' | 'tablero'` en `directVisualsFromProject` (por defecto `'plantillas'`).
- Con `'tablero'`, tras el bucle de escenas se redibujan los clips con el motor y se actualizan
  `renderPath` y `sha256` de cada selección. `resourceId` pasa a `TABLERO@<escena>`.
- **Comprobación:** en una copia del proyecto, el montaje sale con los mismos huecos y duraciones que antes;
  con `'plantillas'` el resultado es idéntico byte a byte al de hoy.

### Fase 3 — El selector en la app
- «Estilo de visuales: Plantillas / Tablero», al lado del de Motion; se guarda en `project-state.json`.
- Sólo vertical en esta fase; en horizontal el selector queda en Plantillas.
- **Comprobación:** crear un vídeo corto de principio a fin en el banco de pruebas y exportarlo con subtítulos.

### Fase 4 — Más fotos y piezas sin foto
- Decisión pendiente de John: cuando no hay foto, (a) saltar la pieza y dar el hueco al stock,
  (b) imagen con IA, o (c) dibujo sencillo. Propuesta: empezar por (a).
- Pedir al director dos fotos por pieza cuando el tema lo permite (la segunda va montada en la esquina).
- **Comprobación:** medir en tres vídeos reales cuántas piezas salen con foto, antes y después.

### Fase 5 — La cámara sigue a la voz
- Como en la prueba de Tesla: llegar a la pieza cuando la voz dice su palabra, en vez de por clips fijos.
- Whisper escribe los números con cifras y parte palabras: se casa por tiempo de frase, no por texto.
- Aquí el tablero puede cubrir tramos largos seguidos; toca el reparto del montaje, por eso va después.

### Fase 6 — Horizontal: otras formas de tablero (ideas de John del 12-11)
- En horizontal hay más campo: 3-4 piezas visibles a la vez.
- **Mapa conceptual:** una pieza central y ramas; la cámara sale del centro y vuelve.
- **Formas según el contenido:** línea de tiempo (fechas), cadena (causa → efecto), mapa (un sujeto y sus partes).
  El director elige la forma.
- **Cierre con figura:** al alejarse, el hilo dibuja una forma simple (círculo, triángulo, flecha, una letra).
  Sólo cuando el tema la da; una palabra forzada descoloca las piezas.

### Fase 7 — Horizontal: fusión con Motion
- No alternar clips de visuals y de motion, sino una sola escena: las piezas del tablero y, entre ellas,
  los iconos que se mueven de Motion.
- Opción aparte y sólo para horizontal. Depende de que las fases 1-6 estén firmes.

## Riesgos

- **Faltan fotos.** Fujimori: 11 de 25 piezas sin foto. Tesla: una sola en todo el vídeo. Sin la fase 4 el
  tablero sale pobre en temas abstractos.
- **Personas reales unidas por un hilo.** El hilo sigue el orden de la narración; no debe leerse como
  acusación. Las fotos de personas siguen pasando por el verificador.
- **Tiempo de render.** En la prueba, 25 clips tardaron menos que el montaje; falta medirlo dentro de la app.
