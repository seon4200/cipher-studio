# Estilos narrativos · plan (sin implementar)

Escrito el 5-11-2026. Es un plan para que John lo revise: todavía no hay código.

## Qué pidió John

- En Crear IA, poder elegir **un estilo de narración** además de la fuente, para videos de 3, 5, 8 y 15 min.
- El estilo se saca **de un canal de YouTube, con 5 a 10 videos** (5 como mínimo), para capturar la esencia del canal y no las manías de un solo video.
- Del canal no basta la forma de contar: hay que sacar **sus puntos fuertes, hacia qué temas tira y qué tipo de información usa**.
- **Escribir con un estilo es también investigar en internet.** El guion nuevo se hace con el estilo copiado y con información buscada, no solo con el texto de origen.
- **Al terminar se borran los textos y los audios.** Solo queda guardado el estilo.

## Medido antes de planear (5-11-2026)

| Qué | Resultado |
|---|---|
| Subtítulos de un video de YouTube con `yt-dlp --skip-download` | 4,3 s, unos 5 KB de texto; no baja ni imagen ni audio |
| Lista de videos de un canal (`--flat-playlist`) | 2 s para 12 videos, con título, duración y vistas |
| Búsqueda de texto en Brave con la clave de CIPHER | 200 en 1,5 s; 5 resultados reales (Clarín, La Nación…) |
| Precio de Brave (medido el 23-10-2026) | 5 USD por 1.000 consultas |

Los subtítulos automáticos de YouTube llegan **en minúsculas y sin puntos ni comas**, y cada línea se repite en el bloque siguiente, porque así va desplegándose el texto en pantalla. Sirven para el tono y la estructura, pero no para medir el largo de las frases.

## Fase 1 · La ficha del estilo

1. **Entrada.** Se pega un enlace de canal, o de 5 a 10 videos sueltos.
   - Con un canal, CIPHER lista sus videos y descarta los de menos de 3 min.
   - Deja marcados los 10 más vistos. John puede quitar o poner; con menos de 5 no se puede seguir.
2. **El texto de cada video.**
   - Primero los subtítulos: los de verdad si existen y, si no, los automáticos.
   - Si no hay ninguno, se baja **solo el audio** y pasa por el mismo Whisper de siempre.
3. **Las medidas, sacadas de los tiempos y no de la puntuación:**
   - palabras por minuto;
   - largo de cada video;
   - lo que dice en sus primeros 15 s (el gancho);
   - cuántas pausas de más de 0,6 s hay por minuto.
4. **La ficha.** La escribe DeepSeek, con Gemini de respaldo como en la reescritura, leyendo todos los textos juntos. Lleva:
   - **forma:** gancho, bloques, ritmo, tono, frases puente, cómo habla al espectador y cierre;
   - **puntos fuertes:** qué hace que el canal funcione;
   - **hacia dónde tira:** temas y ángulos;
   - **tipo de información:** cifras, fechas, estudios, testimonios, casos…;
   - **tics que no se copian:** las muletillas propias del canal, para que el guion no suene a imitación;
   - **el bloque para el prompt:** el texto que sustituye a las partes 1-3 del prompt maestro (ver la fase 3).
5. **Prueba de que no copia.** Ningún trozo de 7 palabras seguidas de la ficha puede estar en los textos del canal. Es la misma vara del «no te repitas» del prompt maestro, y se comprueba **antes** de borrar los textos.
6. **Se guarda y se borra.**
   - La ficha queda en `<userData>/estilos/<id>.json`, con el nombre, el canal, la lista de enlaces (título, duración y vistas), las medidas, el modelo usado y el coste.
   - Los textos y los audios viven en `<userData>/estilos/_trabajo/<id>/` y se borran al terminar, **también si falla o si John cancela**.
   - Al arrancar CIPHER se barren las carpetas de trabajo que hayan quedado de un cierre a medias.
7. **Pantalla.** Un apartado «🎭 Estilos» dentro de Crear IA para crear, leer, corregir, renombrar y borrar fichas.

## Fase 2 · Investigar el tema

1. Con el tema (el texto de origen) y el **tipo de información** de la ficha, la IA escribe de 4 a 6 búsquedas.
2. Las búsquedas van a Brave. Se leen las páginas mejor colocadas, con tiempo y tamaño máximos y el HTML pasado a texto.
3. La IA saca **datos sueltos, cada uno con la página de donde sale**, y solo del texto de esas páginas.
   - Una cifra que aparece en una sola fuente queda marcada como «una sola fuente».
4. El resultado es un **dosier**: la lista de datos con sus fuentes. Se guarda en el proyecto.
5. Si no hay clave de Brave, no sale nada o falla la red, el guion **se escribe igual con el texto de origen** y Crear IA lo avisa. No bloquea.

Coste estimado: 6 búsquedas son unos 3 centavos de Brave, más la IA. Es una estimación y se mide en la primera prueba.

## Fase 3 · Unirlo al guion

El prompt maestro tiene reglas de dos clases. Las que son **de John o de su voz** se quedan siempre. Las que son **de la forma de narrar** las sustituye la ficha.

| Se quedan siempre (la base) | Las sustituye la ficha |
|---|---|
| El rol, «presentaré en cámara», el público de México y el español neutro | 1. Estilo y Tono |
| Ninguna frase pasa de 22 palabras (medido sobre su voz clonada) | Las frases puente |
| No repetir ningún trozo de 7 palabras | El efecto espejo («tú») |
| El gancho del video original se conserva tal cual; la pregunta sigue siendo pregunta; nada de clickbait | Los bloques 2-4 de la estructura |
| El cierre sin pedir comentarios, ni seguir, ni compartir | |
| Toda la parte 4: cómo se escribe para la voz de ElevenLabs | |
| Las reglas de duración y el gancho probado que ya añade `construirPrompt` | |

Además:

- **Con «Mi estilo» el prompt sale idéntico, letra por letra, al de hoy.** Una prueba automática lo comprueba.
- El dosier entra en el prompt como «datos que puedes usar»: **ningún dato que no esté en el texto de origen o en el dosier**.
- Las 3 propuestas siguen igual. Junto a ellas se enseña la lista de fuentes.
- El selector de estilo solo funciona con 3 min o más; con 30 s y 1 min sale apagado.

## Pendiente de Crear IA (de antes)

- **Nada está commiteado.** Son 7 ficheros: `CrearIA.tsx`, `main.tsx`, `duracion-guion.ts`, `guion-para-voz.ts`, `tests/duracion-guion.cjs`, `docs/TENDENCIAS.md` y `docs/CREAR-IA.md`.
- **La voz real de ElevenLabs** no se ha probado dentro de Crear IA en el CIPHER real de John; en el banco de prueba se usó una voz falsa.
- **Los cortos se pasan de largo.** Con 30 s pedidos salen de 38 a 50 s. Arreglarlo toca la reescritura (NO TOCAR) y espera el sí de John.
- Voice Studio y la música siguen como «próximamente».

## Preguntas abiertas para John

1. ¿Vale el reparto de la tabla de la fase 3: la base se queda y la ficha cambia solo la forma de narrar?
2. ¿«Mi estilo» queda elegido por defecto?
