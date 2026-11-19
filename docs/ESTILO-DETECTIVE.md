# Estilo Detective

Un estilo nuevo de **Crear IA** (14-11-2026). El vídeo sale horizontal y entero: tablero de corcho con fotos clavadas, hilo rojo y notas a mano, transiciones de cámara, imágenes verificadas y sonidos. Lo único que se hace a mano es elegir el guion.

## Qué decidió John

- Vive **solo en Crear IA**, como un tipo de vídeo más: Normal · Vídeos cortos · 🕵️ Detective.
- Se hace desde un **vídeo** (enlace o de tu PC: se descarga, se transcribe y se reescribe) o desde un **guion propio**.
- Con Detective quedan **congelados**: Tendencias, Idea, Vídeos cortos, las barras de la mezcla, el estilo de Visuales, las transiciones y el formato (siempre 16:9).
- Siguen activos: duración, estilo narrativo, investigación y voz.

## Cómo funciona

El encadenado es el de siempre hasta la voz. Después, en vez del montaje de mezcla, va el paso **Detective**:

1. `src/renderer/src/main.tsx` (paso `detective`) manda la voz, sus palabras con tiempo y el guion elegido. Las palabras son las de la transcripción que Whisper hizo al generar la voz: no se transcribe otra vez.
2. `src/main/visuals/detective.ts` deja eso en `<proyecto>/detective/` y lanza `python -u detective/crear.py`.
3. `detective/crear.py` hace en fila:
   1. **Contexto**: DeepSeek lee el guion y dice de quién trata (protagonista, empresa, foto del caso). Si el nombre no está en el guion, no hay protagonista.
   2. **Director** (`director_auto.py`): parte el guion en escenas de 2-7 s y DeepSeek elige receta, palabras y búsquedas; el código valida.
   3. **Búsqueda** (`buscar.py`): Pexels y Serper, recortes con `rembg` y el verificador de DeepSeek.
   4. **Dibujo** (`motor.py`): cada escena por capas en su `.mp4`, con varios procesos a la vez.
   5. **Sonidos** (`sonidos_reglas.py --solo-audio`): `mezcla.m4a` con la voz, los efectos y la cama.
4. Al timeline van **un clip por escena** (se pueden borrar o mover) y un audio **«Voz + sonidos (Detective)»**.

Cancelar mata el proceso entero. Los avisos del final dicen cuántas imágenes faltaron y qué fotos son de prensa.

## Reglas que ya trae (salieron de los vídeos de prueba del 13 y 14-11)

- **Protagonista**: hasta la primera escena de delitos ajenos (guerras, tráfico, pedofilia), toda escena que habla de él lo muestra a él o a su empresa. Lo que lleva su nombre se busca en Serper, porque Pexels no tiene personas reales ni marcas.
- **Acusaciones**: en escenas de delitos ajenos no sale ninguna cara concreta que la voz no acuse por su nombre.
- **Personas reales**: nunca con reserva (nota < 7), nunca en una rejilla y con 8 candidatas.
- **Repetidas**: la misma foto no sale dos veces; se compara la imagen, no solo la dirección.
- **Corcho**: el texto suelto va en tira de papel; la primera foto entra al empezar y entre fotos no pasa más de 1 s.
- **Sonido**: cada efecto se mide por su parte más fuerte contra la voz que pisa (−11 / −15 / −19 dB), con tope de +12 dB.

## Lo que viaja con el código

`detective/` lleva los scripts, las tipografías (`fuentes/`), la textura del corcho (`pieles/`) y los 63 sonidos que usan las reglas más las 5 camas (`sonidos/`, 49 MB). Las claves salen del `.env` de CIPHER. Hace falta Python con `numpy`, `Pillow` y `rembg`, y `ffmpeg`, como para las pegatinas.

## Medido (14-11-2026, audio del CEO, 2 min 3 s)

- De punta a punta, fuera de CIPHER: unos 20 minutos. La búsqueda verificada es la mayor parte.
- 25 escenas que suman 123,53 s, lo mismo que la voz. 43 de 47 imágenes encontradas.
- El protagonista o su empresa salen en 11 de 25 escenas; el contexto lo sacó DeepSeek del guion, sin nada a mano.

## Vertical (18-11-2026)

`--formato=vertical` en `crear.py`, `director_auto.py`, `buscar.py` y `motor.py` dibuja en 1080×1920. Las posiciones de cada receta están en la tabla `_HOR` / `_VER` de `director_auto.py` (la horizontal son los números de siempre: el JSON sale igual que antes). Se compone centrado en x = 497 y dentro de y 170-1500, fuera de lo que tapa TikTok/Reels. Las líneas se parten a 16 letras, un rótulo que no cabe se encoge (`ANCHO_TEXTO`), la cadena baja en zigzag y Pexels da primero vídeo de pie. `revisar_vertical.py <proyecto> [NOMBRE]` hace una hoja con un fotograma por escena y las bandas de la app en rojo.

Probado con el audio del CEO: 25 escenas, 123,53 s, 37 de 40 piezas.

## Detective en Motion (18-11-2026)

Un cuarto estilo de Motion: Automático · Mapa · Objetos · **Detective**, en el editor y en Crear IA. Vale en vertical y en horizontal.

- `src/main/visuals/motion-mapa.ts` (`prepararMotionConEstilo`) lanza `prepararMotionDetective` (`detective.ts`), que ejecuta `detective/motion_detective.py` con el acta del director y el `project-state.json`.
- `motion_detective.py` usa el texto, el titular, los rótulos y las fotos que CIPHER ya verificó (`scenes/<id>.json` junto al acta). Elige receta por reglas (2+ fotos → tablero; año → año; cifra en la voz → contador; pregunta → pregunta; 1 foto → frase, rótulo o pincelada) y dibuja cada escena suelta con sus fotogramas exactos. No busca ni pregunta a la IA: no cuesta dinero.
- **Regla:** una escena sin ninguna foto no se ofrece; ese hueco se lo lleva otra fuente. Si no sale ningún clip, Motion va con Objetos.
- Deja `<proyecto>/motion/detective/` y escribe `motion/manifiesto.json` como el mapa.

Probado fuera de la app con un acta real de 47 escenas (vertical): 26 clips con foto, en 46 s.

## Lo que falta (fase 2)

- **Huecos**: si faltan todas las fotos de un tablero, queda el corcho vacío (en la prueba, 7 s).
- **Cifras inventadas**: el director puso «100 PRUEBAS» donde la voz no da ninguna cifra. Una cifra tiene que estar en la voz.
- **La foto del caso** sale solo si el guion la nombra; con «es un infiel» no basta. Haría falta investigar el tema en la web.
- **Velocidad**: buscar en paralelo, para que un vídeo de 10 minutos no tarde una hora.
- **Verificador** inestable con personas reales (la misma foto sacó un 7 y un 1).
- **Derechos**: las fotos de prensa se avisan, pero no se sustituyen.
