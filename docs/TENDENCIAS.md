# Panel de Tendencias

Este panel recoge lo que produce Cipher Noticias para que John lo revise y lo suba, o para hacer un video con ello. Lo que no se puede medir se dice tal cual y no se rellena con datos de ejemplo.

| Pestaña | Qué hace | De dónde salen los datos | Qué gasta |
|---|---|---|---|
| 🖼️ Imágenes para subir | Revisar, votar y copiar las piezas de Noticias; crear un video desde una pieza | La base de Noticias (`datos/noticias.sqlite`), en **solo lectura** | Nada; «Clasificar con IA» menos de 1 centavo |
| 💎 Ideas nuevas | Eventos de las últimas 72 h con sus señales (medios, horas, crecimiento) y su ángulo para video | La misma base | El ángulo menos de 1 centavo; «Hacer imagen» unos 10 créditos de Serper |
| 🔁 Réplica de referencia | Subir un meme o una publicación que funcionó y obtener versiones propias con fotos nuevas | DeepSeek ve la referencia; las fotos salen de la web, Wikimedia, Pexels, Pixabay y Openverse | Unos centavos de DeepSeek o Gemini por réplica |
| 🎬 Videos virales | Videos en tendencia de YouTube medidos contra la media de su canal | YouTube Data API v3 (`YOUTUBE_API_KEY`) | Gratis: 2 unidades de las 10.000 diarias |

## Cómo probarlo

1. **Imágenes**
   - Abre Tendencias. Deben salir unas 55 imágenes, cada una una sola vez (ver «Cosas medidas»).
   - Vota con el teclado: → me gusta, ← no me gusta, F algo falla, C copiar.
   - Pulsa «🏷 Clasificar con IA» para que funcione el filtro por página.
2. **Crear video**
   - En una imagen, pulsa 🎬 Crear video.
   - Se cierra el panel, se crea un proyecto nuevo y te pide el formato (elige vertical).
   - El guion aparece en la herramienta de Voz a los 30-60 s. Lo escribe la reescritura de siempre (prompt maestro, revisor y respaldo con Gemini).
3. **Ideas**
   - Pulsa ✦ Escribir el ángulo.
   - Con créditos de Serper, prueba 🖼 Hacer imagen en una idea que aún no tenga imagen.
4. **Réplica**
   - Sube una imagen. En 1-2 minutos salen la A y la B.
   - Edita los textos, cambia una foto («⇄ cambiar en la B» o «🔄 otra búsqueda»), elige la página y pulsa ✔ Me gusta.
5. **Videos**
   - Sin clave, la pestaña explica cómo sacarla.
   - Con clave, «⬇ A Ideas» baja el video al panel Descargar.

## Dónde se guarda cada cosa

Todo queda en la carpeta de usuario de CIPHER, dentro de `tendencias/`:

- `votos.json`: tus votos. La clave es la huella del paquete de la pieza, o `r:<réplica>:<variante>` en las réplicas.
- `categorias.json` y `angulos.json`: lo que ya clasificó o escribió la IA, para no volver a pagarlo.
- `gasto.jsonl`: una línea por cada llamada de IA, con el proveedor, el respaldo usado, los tokens y el coste.
- `replicas/<id>/`: `version-A.jpg`, `version-B.jpg` y `meta.json`, que lleva la idea, los textos y el crédito de cada foto.
- `ajustes.json`: el campo `{"raizNoticias": "D:/otra/ruta"}` sirve si Noticias está en otro sitio. También se puede usar la variable `CIPHER_NOTICIAS_DIR`.

No se escribe **nada** en la base de Noticias. La imagen de una idea la hace el propio motor de Noticias (`node bin/pieza.mjs`), con su tope de créditos y sus puertas de calidad.

## Reglas que el código cumple

- **Diamante**: 3 o más medios, 2 o más sumados en las últimas 6 h, y el evento con 24 h o menos. Hoy no hay ninguno porque cada evento lo cuenta un solo medio.
- **Diamante en YouTube**: 8 h o menos y 8 veces o más la media de su canal. Hay dos niveles por debajo: 🔥 viral (6 veces o más) y 📈 creciendo (2,5 veces o más).
- **Réplica**: nunca usa la foto del original ni su marca de agua. Nunca pone caras reconocibles de víctimas reales. Si el original critica a un grupo, la versión nueva lo convierte en una postura («Algunos…»). Religión, guerra y política salen marcadas para revisión.
- **Categorías de riesgo** (chismes, religión y legales): salen con ⚠ y nunca se dan por buenas solas.
- **Respaldo**: si DeepSeek falla por clave, saldo, cuota o caída, la petición pasa a Gemini.
  - Con un 503 se reintenta, y con un 429 se pasa a la siguiente `GEMINI_API_KEY_n`.
  - Un JSON cortado se pide una vez más.
- **Fotos de la web**: si Serper falla (por ejemplo, sin créditos), se busca con Brave. Esto vale también para el montaje de video.

## Cosas medidas el 5-11-2026

- Las 72 filas de la base de Noticias son **55 imágenes**. El motor guarda otra fila cada vez que reintenta una pieza; el panel muestra cada imagen una vez y numera las versiones del mismo evento.
- La clave `DEEPSEEK_API_KEY` del `.env` de CIPHER **es válida**. En Windows hay además una variable de usuario `DEEPSEEK_API_KEY` con una clave **vieja**, que da 401. CIPHER no la usa, porque su `loadEnv` la sustituye por la del `.env`. Pero cualquier programa que lea esa variable sin cargar el `.env` falla. Así le pasó al banco de prueba del panel, que salió adelante por el respaldo de Gemini.
- Serper estaba en **−4 créditos**. «Hacer imagen» no puede funcionar hasta recargar.

## Lo que falta en el motor de Noticias (no es de CIPHER)

- Guardar la **categoría** en una columna `categoria` de `pieza`. El panel la usa en cuanto exista.
- Fuentes de **varios medios** (Serper por tema, Google Tendencias) para que aparezcan diamantes.
- No duplicar filas al reintentar una pieza.
- El punto suelto tras el gancho cuando el resto empieza en minúscula.
- Las dos reglas de fotos que hacen daño.
- Subir el tope de créditos.
