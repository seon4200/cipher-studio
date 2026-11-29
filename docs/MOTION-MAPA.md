# Motion mapa en CIPHER: plan por fases

Motion pasa a tener tres estilos:

- **Objetos**: el de hoy.
- **Mapa**.
- **Automático**: mapa en las escenas que nombran un sitio y objetos en el resto. Desde el 19-11-2026, además, Detective en las escenas que tienen foto, y ahí gana al mapa (ver `docs/ESTILO-DETECTIVE.md`, «Detective separado y Automático con preferencia»).

El mapa vive dentro del porcentaje de Motion: Original, Stock y Visuales no cambian, y las cuatro fuentes siguen sumando 100.

El motor del mapa está en `C:\graphify\mapamundi`. Su punto de retorno es el commit `1eccf43`, del 6-11-2026, y cómo funciona está en su `CLAUDE.md`.

---

## 1. Decisiones de John (6-11-2026)

| Tema | Decisión |
|---|---|
| Formato | De momento solo vertical. Horizontal más adelante, en la fase 6. |
| Audio | Mapa con el audio original y con voz nueva. |
| Crear con IA | También lleva el selector, sobre todo para vídeos que llegan de un enlace de YouTube o Facebook. |
| Salidas | En la carpeta del proyecto, nunca en el mapamundi. |
| Uso | Mezclado con stock y visuales, no en vídeos enteros: «queda aburrido» solo. |

## 2. Lo que ya está medido

| Qué | Resultado |
|---|---|
| Fotogramas por escena | 22 de 22 iguales al `plan.json` del montaje real de xcccc. |
| Tiempo de render | 2,5 a 4 s por segundo de vídeo: 6,7 min para un vídeo de 100 a 160 s grabado entero. |
| IA | Una llamada a DeepSeek por vídeo, de 4.000 a 13.000 tokens. |
| Fotos | Salen del acta, ya verificadas y sin coste: 17 de 22 escenas en xcccc. |
| Palabras del audio original | El audio original no trae tiempos de palabra (0 en los 35 proyectos). Estimados repartiendo cada frase por sus letras: error mediano de 0,07 a 0,09 s, con el 94-99 % de las palabras a menos de 0,3 s (4 proyectos, 2.450 palabras, voz de ElevenLabs). |
| A qué vídeos sirve | 3 de 47 nombran sitios en un tercio de sus escenas o más. Por eso Automático es el que viene por defecto. |
| Horizontal | 9 de 35 proyectos. |

---

## 3. Lo que ya falló con Motion y Visuales, y cómo se evita aquí

Cada fila es un fallo que ya pasó, con su fecha y su causa. La última columna dice en qué fase se previene y cómo se comprueba.

| # | Lo que pasó | Causa | Qué se hace aquí | Fase |
|---|---|---|---|---|
| F1 | «Faltan 0,033 s» tiró un vídeo entero (4-11). | Motion contaba la duración en segundos y el montaje en fotogramas. Además, un segundo sitio (`monta_m2`) pisaba el arreglo. | Una sola regla, la de CIPHER: cada extremo de la escena se redondea a fotogramas con `Math.round` y después se resta. Un único sitio la calcula. Control: `ffprobe` cuenta los fotogramas reales de cada clip y los compara con `plan.json`. | 0 y 5 |
| F2 | Motion buscaba el acta en la carpeta del proyecto y no la encontraba: «sin acta del director». | El acta vive en `visuals-library/test-projects/direccion-*`, no en el proyecto. | El mapa recibe la ruta del acta (`actaDir`), igual que Motion hoy. Nunca la adivina. | 1 |
| F3 | Motion se quedaba hasta 20 min esperando unas consultas que no le tocaban. | Esperaba lo que necesita el stock, no lo que necesita él. | El mapa solo espera al acta y a las palabras, y con tope propio. Si no llegan, se usa objetos. | 1 |
| F4 | `visualsSelections` se perdía tras un montaje completo. | Guardar reemplaza el fichero entero con lo que manda la interfaz. | `motionEstilo` va en `construirEstadoAGuardar` y en las dos listas de dependencias del guardado. Se añade a `tests/persistencia`. | 2 |
| F5 | `selectedTransitions` no se guardaba en ninguno de 97 proyectos. | La clave estaba en el payload, pero no en las listas de dependencias. | Lo mismo que F4: test de viaje guardar → cerrar → reabrir. | 2 |
| F6 | Un −1 en los porcentajes bloqueó el montaje de gfgggg (6-11). | El reparto redondeaba y la última fuente se llevaba el resto, que podía ser negativo. | El estilo no toca los porcentajes. Ya está arreglado con `repartirPesos` (sin commitear, espera tu sí). | — |
| F7 | El project-state se leyó a medias: «position 524288» (6-11). | El stock escribía el fichero sin escritura atómica. | El mapa no escribe nunca en `project-state.json`: solo en su carpeta y en `motion/manifiesto.json`, con escritura atómica. | 1 |
| F8 | R26 y R48 llevaban mudos desde su instalación: pedían claves que el motor no lee. | El índice decía `pieza1`; el motor leía `sujeto`. | Hoy pasó lo mismo con «vista»: la IA no la devolvía porque no estaba en el formato de respuesta. Control: un test que diga si cada campo que pide el director lo lee de verdad el motor. | 0 |
| F9 | Un arreglo en `scene.js` se perdió en el siguiente empaquetado. | Es un fichero generado. | El mapa lee `scene.js` sin copiarlo ni editarlo. Las piezas se validan contra `PZMETA` en cada pasada, así que un reempaquetado no rompe nada en silencio. | 0 |
| F10 | Un diagnóstico entero resultó ser la app corriendo otra versión. | Hay varios worktrees. | Antes de juzgar en la app se comprueba el CommandLine de `electron.exe`. El mapamundi se llama con su ruta en `.env` (`MAPA_DIR`), no con una ruta a mano. | 1 |
| F11 | Guardar `index.ts` o `shared/` reinició la app; varias veces seguidas la cerró del todo. | vite-plugin-electron recompila el main. | Las fases 1 a 3 se hacen cuando John lo diga y sin pasada en marcha (`Get-Process ffmpeg,whisper`). Se agrupan los cambios para guardar pocas veces. | 1 a 3 |
| F12 | Dos clics en Construir lanzaron dos pases de stock y quemaron la cuota de Pexels. | Nada impedía el segundo pase. | Un cerrojo por proyecto en el mapa: si ya hay una pasada, la segunda se rechaza. | 1 |
| F13 | El montaje vuelve a pasar el stock aunque ya se preparó (6-11). | `local-mix-build` repite `prepararStockParaMezcla`. | El mapa se genera una vez, en `motion-prepare`. El montaje solo lee su manifiesto. | 1 |
| F14 | Un render de Visuales falló con `ERR_UNESCAPED_CHARACTERS`. | La familia P exige rutas relativas, y el error apuntaba al síntoma. | El manifiesto lleva rutas absolutas; `motion.ts` exige que el fichero exista. Hay un test con «John Benites», con espacio, en la ruta. | 0 |
| F15 | DeepSeek dio 401. | Una clave vieja en las variables del sistema ganaba a la del `.env`. | CIPHER pasa la clave al proceso del mapa de forma explícita. El mapa no lee ni el sistema ni rutas a mano. | 0 y 1 |
| F16 | El director de Gemini se quedó 5 min colgado. | Ninguna llamada tenía tope. | DeepSeek con tope de tiempo y 1 reintento. Todo el proceso del mapa tiene su tope; al pasarlo se cierra el árbol entero (`taskkill /T /F`). | 0 y 1 |
| F17 | «Compilar no es funcionar»: medidas sobre lo que no era (visuals no es motion). | Se midió el sistema equivocado. | Cada fase cierra con un vídeo real exportado y medido: fotogramas, decodificación y duración. Que pase `tsc` no basta. | todas |
| F18 | `main.tsx` pasó de LF a CRLF: un diff de 7.600 líneas que tapaba el cambio. | Un script cambió los finales de línea. | Se edita con Edit, nunca con scripts, y se revisa `git diff --stat` antes de commitear. | 2 y 3 |
| F19 | 40 MB de mp4 a punto de entrar en git. | El `.gitignore` de CIPHER no tapa `*.mp4`. | Los clips del mapa viven en `<proyecto>/motion/mapa/`, fuera del repo. `git add` siempre con nombres de fichero. | todas |
| F20 | Un punto de retorno al que le faltaban las fotos. | Restaurar solo el código no devuelve el vídeo. | El punto de cada fase dice qué contiene: el código en git y las fotos y clips en la carpeta del proyecto. Se comprueba rehaciendo un vídeo desde el punto. | todas |
| F21 | La reescritura se pasa de duración en los cortos (Crear IA). | Está en el prompt maestro, en NO TOCAR. | No le afecta al mapa: sigue a la voz que haya, dure lo que dure. | — |

---

## 4. Las fases

### Fase 0 · Preparar el mapamundi para CIPHER

No toca CIPHER y no reinicia la app.

**Entra cuando:** el mapamundi está en `1eccf43` y `git status` está vacío. Ya cumplido.

**Pasos:**
1. **Salidas en el proyecto.**
   - `--salida <proyecto>/motion/mapa/` recoge guion, palabras, fotos, clips y `manifiesto-mapa.json`.
   - El servidor de `render.js` sirve también esa carpeta.
2. **Una entrada para CIPHER:** `node cipher.js --acta --estado --salida [--escenas]`.
   - Al terminar imprime un JSON con escenas, clips, fallos y avisos.
   - Sale con código 0 o ≠ 0.
3. **Robustez.**
   - DeepSeek con tope y reintento (F16).
   - Cada clip se graba por separado y el manifiesto se escribe aunque falle uno.
   - La clave y la ruta de Motion llegan por el entorno (F15).
4. **Audio original.**
   - Sin `newAudioSegments[].words`, se usa `transcriptSegments` con tiempos estimados.
   - Hay que medirlo con un audio humano: comparar contra una pasada de Whisper con palabras en un proyecto.
5. **Idioma.** El nombre sirve para buscar en el atlas, y el texto que se ve sale en el idioma de la voz.
6. **Contrato director → motor (F8).** Un test que falle si la IA puede devolver un campo que el motor no lee, o al revés.

**Control (sí o no):**
- [x] En xcccc, los fotogramas de cada clip, contados con `ffprobe`, son iguales a los de `plan.json` (F1): **22 de 22**, todos se decodifican limpios (`pruebas/fotogramas.js`, 7-11).
- [x] Lo mismo con audio original y voz humana (7-11, ya con saldo): **gggg 37 de 37** (no nombra sitios: mapa en 0 escenas, en Automático iría todo a objetos) y **zahara 27 de 27** (polvo del Sahara a la Amazonía: mapa en 18 de 27). El Darién no es un proyecto de CIPHER (no tiene `plan.json`) y se cambió por zahara.
- [x] Fallo encontrado mirando los fotogramas de zahara, no los números: «vista cerca» en frases sin sitio se acercaba al centro del Atlántico (23 s casi negros). Arreglado en `motor/colocar.js` para todos los vídeos: se acerca a lo último nombrado en tierra. 27auto sigue con 0 fuera de zona y 0 solapes.
- [x] Después de cada pasada, el mapamundi solo tiene los cambios de código: ningún fichero de vídeo (F19).
- [x] Con DeepSeek colgado a propósito (tope 3 s): un reintento, código 1 a los 6,9 s, sin manifiesto, y el viejo borrado. Con el 402 real: código 1 a los 2,3 s, sin reintento.
- [x] Una ruta con espacios funciona (F14): todo se probó en `…\proyecto de prueba\…`.
- [x] Una segunda pasada sobre la misma carpeta se rechaza al instante, con código 3 (F12).
- [x] `pruebas/contrato.js`: 16 grupos, 46 campos probados uno a uno, y la escena carga el guion completo sin problemas. Quitando «vista» del contrato, como estaba el 6-11, la prueba lo detecta.

**Audio original, medido el 7-11:** los tiempos estimados no pasan la vara con voz humana. Dan 84 % en gggg y cccc y 87 % en dddd y lll, que se habían apartado para comprobarlo, frente al 90 % pedido; ElevenLabs da 97 %. Así que `cipher.js` pasa `whisper base` (el de CIPHER) con palabras sobre el audio original: 41 s para 136 s de audio, con 0,02 s de diferencia mediana frente a `small`. Si falla, sigue con las estimadas y avisa.

**Vuelta atrás:** `git revert` en el mapamundi.

### Fase 1 · CIPHER por dentro, sin interfaz

**Entra cuando:** la fase 0 está cerrada y John da el sí, porque la app se reiniciará (F11).

**Pasos:**
1. **`motion-prepare` acepta `estilo`.** Si no llega, es «objetos» y el camino de hoy no cambia.
2. **`src/main/visuals/motion-mapa.ts`.**
   - Lanza el mapa con la ruta del acta (F2).
   - Espera solo al acta y a las palabras (F3), con tope y cierre del árbol de procesos (F16).
   - Lleva un cerrojo por proyecto (F12).
3. **Un solo escritor de `motion/manifiesto.json`,** con escritura atómica (F7).
   - Por cada escena escribe un clip: el del mapa si toca, y si no, el de objetos.
   - Guarda `manifiesto-objetos.json` y `manifiesto-mapa.json` para saber de dónde salió cada clip.
4. **`validarMezcla`.**
   - Con Mapa o Automático exige `MAPA_DIR`, los datos y Playwright.
   - En horizontal usa objetos y lo dice.
5. **Tests `node --test`** del reparto de clips y de la validación.

**Hecho el 7-11-2026 (sin commitear):** `src/main/visuals/motion-mapa.ts` (estilo, turno por proyecto, `prepararMapa`, `combinarClips`, `prepararMotionConEstilo`); `motion-prepare` lee `params.motionEstilo`; `validarMezcla` recibe el estilo; `MAPA_DIR` en el `.env`; `tests/motion-mapa.cjs`.

Una decisión que el plan dejaba abierta (los pasos 4 y 5 del control se contradecían): **sin `MAPA_DIR` configurado se rechaza al arrancar** (imposible); **con `MAPA_DIR` puesto pero fallando, se usa objetos y se avisa** (degradado).

**Control (sí o no):**
- [x] `tsc` pasa; `tests/motion-mapa.cjs` 8 de 8, con una pasada real de `cipher.js` lanzada desde `prepararMapa`; `tests/repartir-pesos.cjs` 7 de 7.
- [x] Un proyecto antiguo, sin estilo, va por el mismo camino de siempre: `estiloDeMotion(undefined)` es «objetos» y llama a `prepararMotion` con las mismas opciones. Se comprobó leyendo el código y con un test, no comparando el sha256.
- [ ] Con «mapa» sobre una copia de xcccc, el vídeo exportado se decodifica sin errores y dura lo mismo que la voz. **Pasa a la fase 2**: hace falta el selector para lanzarlo desde la app.
- [x] Con `MAPA_DIR` roto a propósito, devuelve objetos y avisa (test).
- [x] Un segundo pase sobre el mismo proyecto se rechaza (test del turno; el handler lo usa).

**Vuelta atrás:** revertir el commit de la fase. El estilo por defecto es «objetos», así que el código nuevo no se ejecuta.

### Fase 2 · El selector en el editor

**Pasos:**
1. **Tres botones bajo el deslizador de Motion.**
   - Solo aparecen con Motion por encima de 0.
   - En horizontal, Mapa y Automático salen desactivados y dicen por qué.
2. **`motionEstilo` se guarda en el proyecto** (F4 y F5). Un proyecto antiguo se abre en Objetos; uno nuevo empieza en Automático.
3. **Preload y `types.d.ts`** pasan el estilo a `prepareMotion`.

**Hecho el 7-11-2026 (sin commitear):**
- Selector debajo de Motion, solo con Motion por encima de 0.
- `motionEstilo` en el guardado, en las dos listas de dependencias y en las dos cargas.
- Un proyecto nuevo empieza en «auto»; uno viejo se abre en «objetos».
- Se pasa a `prepareMotion` y está en `types.d.ts`.
- **Fuera de vertical** (horizontal y también **cuadrado**, que el plan no nombraba), Mapa y Automático salen apagados. El backend usa `noEsVertical`.

**Control (sí o no):**
- [x] `test:persistencia`: `motionEstilo` está en las dos listas de dependencias y vuelve igual tras guardar, cerrar y reabrir (32 de 32 campos). El único fallo que da la prueba es anterior y ajeno: `transcripcionCruda`, `correccionTranscripcion` y `verificadorFotosId` no están en su muestra.
- [x] Un proyecto antiguo se abre en Objetos, por código: sin el campo, `setMotionEstilo('objetos')`. El backend, sin estilo, va por el camino de siempre.
- [x] `git diff` de `main.tsx` no cambia los finales de línea (F18): mis líneas son unas 45 de las 290 del diff; el resto es de otras sesiones.
- [ ] **Vídeo real desde la app**: xcccc (vertical, Motion 20 %) en Automático. El vídeo exportado se decodifica, dura lo que la voz y lleva clips con `maqueta: mapa` en `motion/manifiesto.json`. Lo lanza John.

### Fase 3 · Crear con IA

**Pasos:**
1. **El mismo selector en su panel de porcentajes,** recordado en `crear-ia:motionEstilo`. Se bloquea con `crearFormato` horizontal.
2. **El estilo llega al proyecto antes de `handleLocalMixBuild`.**

**Control (sí o no):**
- [ ] Desde un enlace de Facebook con sitios, en Automático, sale al menos un clip de mapa.
- [ ] Un vídeo sin sitios sale todo en objetos y sin errores.

### Fase 4 · Medir con vídeos reales

Tres vídeos: uno de viaje (el Darién), uno mixto (Karl) y uno reflexivo sin sitios.

Se mide:
- qué escenas con sitio acabaron en Motion y cuáles se llevó otra fuente;
- los minutos que añade el mapa;
- los fallos.

Se decide con datos:
- si Motion y el mapa se generan a la vez o en fila;
- si hace falta dar prioridad al mapa en el montaje. Eso es NO TOCAR y necesita el sí de John.

### Fase 5 · Endurecer

Las suites de render tienen dos tests de píxeles que fallan por entorno: hay que separarlos de las regresiones de verdad.

Se añaden al CI local:
- un test de fotogramas, que compara el manifiesto con el plan (F1);
- un test de contrato, director contra motor (F8).

### Fase 6 · Horizontal

El lienzo, la zona segura, el centro del globo y los márgenes en 16:9. Se reutiliza lo que valga de la regla horizontal de Motion, aprobada el 3-11.

**Control:** el mismo guion da 0 cosas fuera de zona en los dos formatos.

---

## 5. Respuestas de John (7-11-2026)

1. **Los tres estilos se quedan: Objetos, Mapa y Automático.** Automático funciona como se propuso: una escena va al mapa si el director de mapa dejó en ella un sitio, una ruta o un recurso válido; si no, va a objetos.
2. **El mapa tiene que valer con el audio original y con la voz de ElevenLabs.**
   - Con ElevenLabs ya hay tiempos de palabra reales (`newAudioSegments[].words`).
   - Con el audio original se empieza con tiempos estimados, que cuestan cero. Solo están medidos con voces de ElevenLabs, así que el paso 4 de la fase 0 los mide con un audio humano.
   - Si ahí fallan (más de 0,3 s en más del 10 % de las palabras), se pasa a una segunda pasada de Whisper con palabras, solo para el mapa. El Whisper de hoy (NO TOCAR) no se cambia.
3. **Los arreglos F6 y F7 aún no se commitean.**
   - Consecuencia: la fase 1 toca `main.tsx` y quizá `preparar-stock.ts`, donde ya hay cambios sin commitear.
   - Al commitear la fase 1 habrá que separar lo de cada uno por trozos, o commitear antes F6 y F7. Se preguntará entonces.

## 6. El estilo «prensa» (19-11-2026)

El mapa de Motion sale con otro acabado, sacado como reglas de un vídeo de referencia que le gustó a John (`docs/DETECTIVE-REGLAS-PLANOS.md`, apartado C): mapa oscuro, el país pintado en plano o con su bandera, fila de banderas, titular en tarjeta con las palabras clave en rojo y la cifra grande. Todo el cambio vive en el mapamundi (`MAPA_DIR`); en CIPHER no se tocó código. Está explicado en el `CLAUDE.md` del mapamundi, sección «El estilo "prensa"».

- `MAPA_ESTILO=clasico` en el `.env` vuelve al acabado anterior. Un guion de los de antes sale idéntico (0 píxeles distintos).
- El director del mapa pregunta por tandas de 14 escenas (`MAPA_LOTE`): con 47 escenas la respuesta de DeepSeek llegaba cortada.
- **Crédito obligatorio** en los vídeos que enseñen banderas: «Banderas: OpenMoji, CC BY-SA 4.0».
- Reglas que salieron al probarlo por el camino de la app: un país pintado en plano no se mira desde dentro; una foto o un icono no tapan nunca un titular, una cifra ni la fila de banderas; y un país se encuadra por su parte principal (Estados Unidos sin Alaska, Francia sin la Guayana).
- Rusia y Canadá no caben en plano: salen en el globo, más pequeños.
- Medido por el camino de la app (`prepararMotionConEstilo`, estilo Mapa) con el vídeo «fff»: 47 clips, todos de mapa y ninguno roto, en 329 s; el director puso sitios en 12 de las 47 escenas.
- Falta un vídeo real dentro de la app.
