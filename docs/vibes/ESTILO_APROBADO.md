# COLLAGE EDITORIAL FOTOGRÁFICO DE PAPEL

**Versión:** `vibes-editorial-photographic-paper@2.0.0`  
**Estado:** dirección visual aprobada por el usuario.  
**Alcance:** generación de imágenes en la automatización Vibes. Los estilos previos se conservan en `docs/vibes/historico/` y en los manifiestos de sus trabajos; no se reescriben.

## A. Identidad visual que se conserva

- Formato vertical 9:16.
- Fotografía predominantemente en blanco y negro, con detalle reconocible y contraste claro.
- Fondo de papel de color: marfil, naranja quemado, teal apagado o azul marino.
- Textura discreta de impresión y fotocopia.
- Recortes con bordes blancos naturales, estrechos o moderados.
- Sombras cortas que sugieren capas de papel, sin convertir los elementos en objetos 3D flotantes.
- Apoyos gráficos sencillos: curvas, líneas, puntos, bloques de papel y símbolos.
- Acentos de color limitados, usados para destacar una relación.
- Acabado adulto, editorial y explicativo.

## B. Recursos permitidos

Pueden convivir, según lo que necesite la idea:

1. Objetos recortados siguiendo su silueta.
2. Fotografías rectangulares con margen blanco.
3. Fotografías sobre papel rasgado.
4. Pequeños recortes fotográficos secundarios.
5. Diagramas conceptuales sencillos sobre el fondo.

No es obligatorio usar todos los recursos en cada imagen. Las fotografías rectangulares pueden conservar su propio fondo. En el conjunto debe seguir siendo visible el montaje de elementos independientes sobre papel.

## C. Variedad

Elegir para cada escena según su idea el protagonista y sus apoyos, la posición y el tamaño, un encuadre cercano o amplio, una composición central, lateral, diagonal o distribuida, el tipo de recorte, y el fondo y color de acento.

- No colocar siempre un objeto grande abajo y tres apoyos arriba.
- No repetir una composición cambiando únicamente el objeto.
- No forzar diez objetos distintos si una repetición tiene una función narrativa clara.
- No convertir “editorial” en “antiguo”: pueden aparecer objetos actuales.

## D. Claridad narrativa

Antes de redactar cada prompt, definir qué debe entender el espectador, qué objeto o imagen lo representa, qué aporta cada apoyo y qué relación visual une los elementos. Eliminar apoyos que solo llenen espacio. Las líneas deben conectar, dirigir o representar ritmo; los puntos no deben aparecer por costumbre. Preferir una relación clara a una metáfora complicada.

## E. Límites

- Sin personas, caras, manos o siluetas humanas.
- Se permiten modelos anatómicos educativos no gráficos cuando el tema lo justifique, como una cóclea o un cerebro. No son obligatorios.
- Sin texto legible, números, etiquetas ni logotipos solicitados.
- Sin estética infantil, juguetes, iconos 3D brillantes ni ilustración vectorial del protagonista.
- No añadir plantas, adornos o elementos ajenos al contenido.
- No reproducir marcas de agua de las referencias como parte del diseño. El servicio puede añadir su propia marca de agua; no se promete que el archivo quede libre de ella.
- No presentar diagramas decorativos como mediciones científicas.

## F. Referencias y aprobación

Las referencias sirven para conservar materiales, contraste, recorte y jerarquía. No constituyen una lista de objetos que deban repetirse ni una distribución que deba copiarse.

Distinguir siempre entre:

- Dirección visual elegida por el usuario.
- Resultado técnicamente válido y descargado.
- Imagen individual aprobada visualmente por el usuario.

Una descarga correcta no aprueba su estética. Mantener los prompts exactos y la versión de estilo usada por cada escena para conservar la trazabilidad, también si el estilo cambia mientras un trabajo está en curso.

## G. Movimiento — fase posterior

Mantener la fórmula ya probada: imagen original inmóvil, cámara fija y uno o dos apoyos gráficos que aparecen o entran y se detienen. No modificar esta regla ni generar animaciones durante una fase de solo imágenes. La instrucción describe la dirección solicitada, no garantiza que Vibes la respete.

## Ejecución

Los prompts específicos de escena contienen la dirección necesaria y se envían sin añadirles automáticamente otro párrafo de estilo, referencias visuales o moodboard. La configuración estructurada de estilo sirve como registro y como respaldo del constructor de prompts; el CLI `vibes_clips` ejecuta los textos del plan. Revisar cada resultado individualmente.
