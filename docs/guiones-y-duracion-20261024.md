# Guiones: duración, los dos caminos y lo que falta — 24/10/2026

Acordado con John el 24 de octubre. **El camino A se implementa ahora; el camino B queda
aparcado a propósito y documentado aquí para no volver a decidirlo.**

---

## El problema que lo originó todo

Un vídeo de 83 segundos produjo un guion de 5.666 caracteres: **6,5 minutos de voz**.
ElevenLabs cortó a los 40 s y el vídeo no se pudo hacer.

Medido sobre los 69 proyectos con guion guardado:

```
expansion mediana   1,00x   <- en 67 de 69 nunca se reescribio
prueba-eleen        5,00x   1.134 -> 5.666 caracteres
kkkk                4,21x   1.134 -> 4.776 caracteres
```

**Cuando el prompt reescribe de verdad, multiplica por 4-5.** La causa no es relleno de
palabras: es estructura de más. `src/prompt-maestro.txt` pide cinco actos obligatorios y
**no dice en ningún sitio cuánto debe durar el guion**. Se verificó que ese prompt está
completo —comparado línea por línea con la copia que guarda John, idénticos salvo el título
y la línea del marcador— y que nunca se ha editado (un solo commit en git).

---

## El ritmo de habla de John, medido

26 audios reales de sus proyectos, `transcriptSegments` contra la duración:

| banda | audios | mediana | rango |
|---|---|---|---|
| cortos (< 90 s) | 11 | **18,1 car/seg** | 16,2 – 22,9 |
| medios (90-180 s) | 12 | **15,4 car/seg** | 13,8 – 17,5 |
| largos (> 180 s) | 3 | **16,5 car/seg** | 12,6 – 18,6 |

Mediana global: **16,5 car/seg · 174 palabras/minuto**. Habla más rápido en los cortos.
El botón debe usar el ritmo de su banda, no la media global.

---

## El botón de Tiempos (camino A)

Aparece **en cuanto termina la transcripción**, al lado. Cinco opciones.

| botón | caracteres | estructura | gancho | bucles | datos reales |
|---|---|---|---|---|---|
| 1 min | ~1.100 | **3 bloques** — Gancho+Enigma / Núcleo / Cierre | 3-5 s | 1 | 1, y es el gancho |
| 3 min | ~2.800 | **4 bloques** — Aterrizaje y Cierre fundidos | 5-8 s | 2 | 2 |
| 5 min | ~4.950 | **los 5 actos tal cual** | 10-15 s | 3-4 | 3 |
| 8 min | ~7.900 | 5 actos, Desarrollo en **2 módulos** | 10-15 s | 5-6 | 4-5 |
| 15 min | ~14.850 | 5 actos, Desarrollo en **4-5 módulos** | 15-20 s | 9-10 | 7-8 |

**Lo que escala con la duración no son los actos: es cuántas veces se vuelve a enganchar.**
Un bucle cada ~90 segundos. A partir de 8 minutos entran además:

- **subida de tensión en el minuto 3-5**, donde varias guías sitúan la caída de retención
- **recapitulación** cada ~5 minutos

### Dos cosas del prompt que están en absoluto y deberían ser relativas

1. **«El Gancho Orgánico (Los primeros 15 segundos)»** — 15 s fijos son el 25 % de un vídeo
   de un minuto y el 0,8 % de uno de treinta.
2. **«Cada sección debe abrir un nuevo bucle de curiosidad»** — con cinco secciones son
   siempre cinco bucles, dure lo que dure.

---

## El estilo de John, convertido en reglas contables

El prompt los nombra pero no los cuantifica, así que el modelo los aplica a ojo.

| pilar | regla |
|---|---|
| **Dato real / científico** | cada bloque abre con un dato verificable del texto original, y ese dato **es la intriga, no el adorno** |
| Efecto Espejo («Tú») | 1 vez en 1 min · 2 en 3 min · 3 en 5 min · 1 por módulo en largo |
| Neuro-traducción | todo concepto técnico se traduce a algo visible antes de seguir |
| Oraciones cortas | máximo 18 palabras en el gancho y en los cierres de bloque |
| Frases puente | una obligatoria entre bloque y bloque |
| Disonancia cognitiva | cada bucle cuestiona una creencia, no solo promete información |

---

## Los dos caminos

### Camino A — reescribir desde un vídeo. SE IMPLEMENTA AHORA.

**La premisa es de John y es el núcleo de todo:** si pasa el audio de un vídeo, ese vídeo ya
funcionó. Es un diamante. Tirar su gancho para inventar otro es tirar la prueba.

Regla de fidelidad del gancho, decidida por él:

```
Las PRIMERAS PALABRAS del original se conservan tal cual.
Las siguientes se cambian ligeramente -- mismo sentido, su voz.
A partir de ahi, se escribe normal con su estilo.
```

Y el contenido: **lo que el original narra se conserva entero** — datos, orden de las
revelaciones, desenlace. John aporta tono, ritmo, Efecto Espejo y cierre.

Los primeros 10-15 segundos se extraen de `transcriptSegments`, que ya los trae con sus
tiempos exactos. No hace falta nada nuevo para obtenerlos.

Hoy el prompt hace lo contrario: «REESCRIBIRLO POR COMPLETO» y «Inicia directamente con la
afirmación más disruptiva que encuentres en el texto original» — es decir, autoriza a
descartar el gancho probado.

### Camino B — crear desde una idea o una noticia. APARCADO.

**El apartado existe dibujado y no está conectado a nada.** Comprobado el 24/10/2026 en
`src/renderer/src/main.tsx`:

- el botón `✦ Generar propuestas de guión` (línea ~5336) **no tiene `onClick`**
- las pestañas `Guión` y `URL` son textareas **sin `value` ni `onChange`**: no guardan nada
- `crearDuration` (`'30s'…'30m'`) se pinta y **no lo lee nadie**
- `crearIdea` solo sirve para habilitar el botón

Falta el apartado entero: handler, llamada al modelo, las tres propuestas narrativas, y la
descarga del artículo cuando se pega una URL. Aquí es donde entra el catálogo de ganchos.

---

## Catálogo de ganchos (para el camino B)

Investigado el 24/10/2026. No existe ningún marco canónico de retención con evidencia
detrás; lo que hay son guías de creadores y de empresas que venden herramientas.

- **[rediumvex/viral-hooks-skill](https://github.com/rediumvex/viral-hooks-skill)** — el que
  mejor encaja, y es una skill de Claude Code. **100 fórmulas en 10 categorías**: Curiosity
  Gap, Contrarian/Pattern-Interrupt, Authority & Proof, Emotional Trigger, Listicle, Question,
  Story & Narrative, Myth Buster, Specificity & Data, Personal Confession. Recomienda
  combinar un gancho de «parar el scroll» con uno de retención por vídeo.
  **Adaptado de `social-media-hooks-database` (MIT), pero el repositorio no muestra licencia
  propia: hay que comprobarla antes de usarlo.**
- **[shixinzhang/tiktok-viral-hooks](https://github.com/shixinzhang/tiktok-viral-hooks)** —
  despiece diario de un vídeo viral: transcripción, mapa mental y la fórmula del gancho.
  Parte en chino.

Sobre la cadencia de bucles: la cifra de «cada 90 segundos» aparece, pero
[unas fuentes dicen 60-90](https://dev.to/agentworkshop/how-to-write-a-youtube-script-for-retention-open-loops-payoffs-and-b-roll-cues-4o38)
y [otras 45-90](https://prepublish.ai/guides/script-structure-guide). **Son heurísticas, no
datos.** Lo único en que coinciden todas: cambiar algo cada 30-60 s y cerrar siempre el bucle
que se abre. Para medirlo de verdad harían falta las gráficas de retención de YouTube.

---

## Deuda técnica que esto destapa

### `max_tokens: 8000` es el techo de los guiones largos

En `src/main/index.ts` (llamada a DeepSeek). Son unos **24.000-32.000 caracteres** de salida.
Con el botón de 15 minutos (~14.850) hay margen; **25 y 30 minutos (23.250 y 27.900) están en
el techo o pasados**. Por eso los botones se quedan en 15 por ahora. Si algún día se quieren
30 minutos, hay que subir ese límite o generar por partes — y comprobarlo, no suponerlo.

### El tiempo de espera de ElevenLabs son 40 s fijos

`index.ts:1616`, `}, 40000)`. No depende de la longitud del texto. Propuesta sin aplicar:

```js
const tope = Math.min(600000, 60000 + text.length * 45)
```

### Qué modelo reescribe mejor: SIN MEDIR

Hoy es DeepSeek `deepseek-v4-pro`. Que ChatGPT o Gemini escriban mejor en español **es una
opinión mientras no se mida**. Lo medible es el techo de salida. La prueba pendiente: la misma
transcripción por los tres modelos con el mismo prompt y el mismo límite, entregada a ciegas.

### Frases demasiado cortas cuando se usa el audio original

Ver `docs/` y la medición del 24/10: con el audio original de un vídeo tipo lista hablada, el
45 % de las frases de Whisper bajan de 1,5 s y los clips salen de 1 s. La media de los 68
proyectos es 8 %. Falta un paso que **funda frases cortas antes de montar**; el sitio previsto
(`localMixScenes`) lo llenaba un panel que ya no se pinta, así que llega siempre vacío.

### El director por defecto es DeepSeek y Visuales no lo admite

`DEFAULT_DIRECTOR_PROVIDER = 'deepseek'` en `src/shared/director-provider.ts`. Con DeepSeek
elegido y Visuales > 0, `main.tsx:2508` fuerza ChatGPT **con el modelo vacío** y el canal
responde `CHATGPT_MODEL_REQUIRED`. Cualquier proyecto nuevo nace así. Hay que elegir ChatGPT
a mano (con `gpt-6-luna`), Claude o Gemini.
