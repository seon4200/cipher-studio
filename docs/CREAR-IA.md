# Crear IA

Hace un video entero en fila, a partir de un enlace, una noticia de Tendencias o un guion propio. No tiene lógica propia: llama a las mismas funciones que los botones del editor. Esas funciones son la descarga, Whisper con su corrección, la reescritura con el prompt maestro, ElevenLabs y el montaje de mezcla. Por eso lo que se arregla en el editor queda arreglado aquí.

El código está en dos sitios:

- `src/renderer/src/CrearIA.tsx` pinta la pantalla.
- En `src/renderer/src/main.tsx`, el bloque `CREAR IA: EL ENCADENADO` lleva el encadenado.

## Fuentes

| Pestaña | Pasos |
|---|---|
| 🔗 Enlace de video | descargar → Whisper → corrección → 3 guiones → eliges → voz → montaje |
| 📰 Desde Tendencias | 3 guiones del texto de la noticia → eliges → voz → montaje |
| 📄 Guion propio | con «como el original», tal cual → eliges; con otra duración, 3 versiones ajustadas → eliges. Luego voz → montaje |

## Decisiones de John (5-11-2026)

- Se para **una vez**, en el guion, antes de gastar créditos de voz.
- Salen 3 propuestas para elegir. Se piden a la vez y son distintas porque la reescritura usa temperatura 0,7; el prompt no cambia.
- La duración puede ser 30 s, 1, 3, 5, 8 o 15 min, o «como el original».
- Voice Studio y la música de fondo salen como «próximamente», porque no tienen motor.
- Quedan fuera:
  - Gráficos y el deslizador IA;
  - el tono narrativo, que choca con el prompt maestro;
  - la pestaña Idea: sin fuentes, el modelo inventa datos.

## Cómo está hecho

- **Cada paso arranca desde un efecto, no desde una función larga con await.** Las funciones del editor leen el estado de su clausura. Encadenadas en una sola función, la tercera leería el proyecto anterior.
- **`intento` sube en cada cambio de paso.** La clave `id:paso:intento` impide lanzar dos veces el mismo paso.
- **El fin de Whisper se lee del estado que deja escrito**: la corrección da su veredicto. El oyente de Whisper no se toca, porque está en la lista de NO TOCAR.
- **Si se abre otro proyecto, el encadenado se para.** Lo hecho queda guardado en su proyecto.
- **El director que tengas elegido se conserva.** Un proyecto nuevo vuelve al director por defecto, que con Visuales es ChatGPT.
- **Cancelar no corta una llamada que ya salió.** Se para al pasar al paso siguiente.
- **Con video en el timeline, el reproductor sale al lado.** Lleva play, atrás y adelante. Mientras eliges guion no aparece, porque las tres propuestas necesitan el ancho.

## Medido en el banco de prueba (5-11-2026)

Hecho con CIPHER entero y la carpeta de datos en un sitio temporal. La voz fue falsa: el audio del video original, para no gastar ElevenLabs.

- Del enlace a «Tú eliges» tarda unos 40 s, y del «Seguir» al video montado unos 7 min, con Gemini como director.
- **La reescritura se pasa en los cortos.** Se pidieron 30 s (543 caracteres) y las tres propuestas salieron de 817 a 929 caracteres, unos 38-50 s. Por eso cada propuesta enseña los segundos de voz que va a dar, en ámbar si se pasa. Corregirlo es cambiar la reescritura, que está en la lista de NO TOCAR. Queda pendiente de que John lo apruebe.
- Con la ruta de un clip por encima de 260 caracteres, Chromium da «Format error» y el reproductor se queda negro. Por eso el nombre del proyecto se corta a 40 caracteres.
