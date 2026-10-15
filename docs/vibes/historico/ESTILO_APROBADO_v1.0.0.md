# Estilo aprobado para Vibes: Collage editorial de objetos

**Versión:** `vibes-editorial-object-collage@1.0.0`  
**Estado:** dirección creativa aprobada por el usuario.  
**Alcance:** imágenes de Vibes y prompts de movimiento asociados. La referencia anterior y sus derivados se conservan en `docs/vibes/historico/` solo para trazabilidad.

## Imagen

Formato vertical 9:16. Collage editorial fotográfico, adulto y documental. La fórmula es **objeto fotográfico recortado delante + contexto gráfico detrás**.

- Protagonista: uno o dos objetos fotográficos en blanco y negro, grandes, reconocibles y nítidos; preferiblemente en la mitad inferior o el centro inferior.
- El recorte lleva un borde blanco de papel ligeramente irregular.
- El fondo es papel con textura discreta y grano de impresión. Usar azul marino, naranja quemado, teal apagado o marfil.
- Las sombras son cortas y suaves.
- Líneas, símbolos, recortes, diagramas o pequeños objetos relacionados con el tema sirven como apoyos gráficos detrás o alrededor del protagonista. Mantenerlos separados y subordinados.
- Dejar espacio libre suficiente para incorporar después una palabra o un icono.
- No mostrar personas, rostros, manos, cuerpos ni siluetas humanas.
- No generar texto legible en la imagen inicial.
- Evitar dibujos infantiles, objetos de juguete, estética de iconos 3D y escenarios fotográficos a pantalla completa.
- Adaptar objetos y apoyos a cada idea; conservar el acabado sin repetir una plantilla de composición.

## Movimiento

La imagen completa permanece inmóvil. El movimiento se limita a uno o dos apoyos gráficos concretos que aparecen o entran y se detienen. No mover el protagonista ni el fondo. No pedir zoom, paneo, cámara flotante, transformaciones, deformaciones, acciones físicas complejas ni secuencias largas de elementos nuevos.

Los prompts son breves y en inglés. Usar esta estructura, concretando los objetos y el apoyo gráfico de la escena:

```text
Use the supplied image as a frozen background. The [main objects] and every existing element stay exactly unchanged.

[One simple supporting graphic appears or slides in and stops.] [Optional exact Spanish word appears.]

Match all new elements to the original image style. No other motion. Fixed camera.
```

Las palabras visibles son opcionales, breves y en español. La instrucción expresa el objetivo creativo, no garantiza que el modelo lo respete: revisar cada resultado antes de aprobarlo.

## Estado y revisión

Este documento reemplaza la dirección editorial clara anterior como referencia activa de Vibes. Los planes nuevos deben usar esta versión y prompts emparejados de imagen y movimiento. La automatización pasa el texto del prompt del plan al SDK sin añadir frases de estilo, moodboards ni referencias de estilos anteriores. El SDK fija `promptModel=gemini-2.5-flash` por defecto; el procesamiento interno de Vibes puede afectar el resultado y no se considera una garantía de fidelidad.
