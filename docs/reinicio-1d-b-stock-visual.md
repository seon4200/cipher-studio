# 1D-B — Selección visual de Stock, fragmentos y formato del proyecto

## Base y conservación

- Repositorio: `seon4200/cipher-studio`.
- Worktree: `C:\graphify\_worktrees\cipher-1d-b-stock-visual-20261010`.
- Rama: `work/reinicio-1d-b-stock-visual-20261010`.
- Base confirmada: `b1a771abbce5fa43f8dceefe5809fd1aede0c83d`, misma revisión publicada en `work/reinicio-1d-a-stock-20261010`.
- Se leyeron `CLAUDE.md` y `docs/reinicio-1d-a-stock.md` antes de editar. No se usaron notas históricas como especificación.
- `aaa`, sus medios y el montaje auditado no se abrieron ni se modificaron. Tampoco se modificaron otros worktrees, configuraciones, `.env` o `dist/index.html`.
- La evidencia permanente de 1D-A sigue en `C:\Users\John Benites\OneDrive\Documents\ChatGPT\Cipher — Reinicio\evidence\cipher-1d-a-stock-20261010`. Contiene diez consultas, treinta candidatos y vistas fijas de nueve candidatos. No contiene vídeos ni respuestas de búsqueda históricas de `aaa`.
- No hay commit ni push.

## Evidencia previa y causas

El informe de 1D-A observó en el montaje anterior que S01 acabó con un martín pescador, S11 con una placa electrónica, S21 con una corredora en parque llano y S23 con una repetición donde la persona seguía sentada. Esas son observaciones del montaje; no se conservaron las respuestas originales de Pixabay. Por ello no se atribuye retrospectivamente cada resultado a la dirección, al buscador o a Cipher.

El código de 1D-A sí demostraba que, antes de evaluar imágenes, el selector podía favorecer orientación y resolución, sin puntuación semántica suficiente ni comparación visual. La respuesta seguía vinculada a la escena que la había solicitado. La ronda de 1D-A dejó posters y recortes simulados; no probó movimiento ni reproducción.

La ronda nueva de 1D-B todavía no se ha iniciado: no se han hecho búsquedas, descargas, evaluaciones SIWC ni construcciones reales. La comparación nueva de S01, S06, S11, S21 y S23 queda pendiente para no presentar la evidencia anterior como resultado nuevo.

## Implementación realizada en el worktree 1D-B

### Propuesta editorial y evaluación visual

- `src/shared/director.ts`, `src/main/build/director.ts`, `src/main/director/validate.ts` y `src/main/director/deepseek.ts` separan intención editorial de consultas. Cada escena incluye propuesta (idea, elemento visible, relación literal/metafórica y justificación), contexto cercano del guion y hasta dos consultas. Se admiten metáforas ilustrativas justificadas sin presentarlas como hechos de la persona.
- `src/main/siwc/runtime.ts` envía el guion completo, la frase de la escena y el contexto junto con imágenes `input_image`; la respuesta queda limitada a IDs, intervalos y recortes proporcionados por Cipher. Se exige respuesta completa y se valida proyecto/plan/revisión/escena y elecciones antes de aplicar.
- La integración usa el proveedor y modelo fijados al comenzar. No cambia de cuenta, proveedor ni modelo silenciosamente. DeepSeek conserva su adaptador, pero no hace evaluación visual automática; presenta revisión manual.
- `src/main/build/providers.ts` primero filtra con metadatos, conserva hasta tres candidatos por consulta y prepara paneles de muestras en varios puntos temporales y con alternativas de recorte. Los metadatos no se tratan como validación visual. Para candidatos elegidos guarda un preview reproducible de 2–3 s. El panel permite comparar muestras y metadatos, ver la decisión automática/manual y reproducir el tramo elegido.
- Una selección pendiente permite escoger candidato, intervalo y recorte manualmente, o reformular de forma explícita una ronda limitada de búsqueda. La decisión queda guardada por escena. Las escenas completas se omiten al continuar; las respuestas tardías se descartan si el plan/proyecto no corresponde.
- La preparación actual descarga la rendition pequeña disponible para producir muestras comparables y registra bytes/tiempo/caché; después descarga la fuente completa del candidato elegido para construir y verificar el recorte real. Aún no hay medición de soporte HTTP Range ni descarga remota parcial del tramo: queda como limitación por comprobar con los candidatos reales. No se atribuye soporte al servidor sin medirlo.

### Formato, dimensiones y recorte

- Se reutilizó el selector de formato ya existente. Antes de planificar un proyecto nuevo debe confirmarse allí 16:9, 9:16 o 1:1. La selección se guarda en `project-state.json` mediante `aspectRatio` y `formatSelectionConfirmed`.
- Cada plan nuevo guarda `outputFormat` con relación de aspecto y dimensiones. Un plan activo fija ese formato; el selector informa que el cambio crea otra versión y conserva el plan y los medios anteriores. El formato restaurado se toma del plan, no de la orientación de la fuente.
- Los planes antiguos con una relación reconocida en su entrada conservan esa interpretación. Si la entrada no permite determinar el formato, la UI exige escoger uno y crear otra versión, sin reinterpretar silenciosamente medios existentes.
- `src/main/build/media.ts` escala proporcionalmente y recorta con encuadres fijos disponibles; incluye `fit` sin recorte adicional. No deforma. `src/main/build/providers.ts` comprueba el intervalo elegido contra la duración real de la fuente y falla si el corte no coincide con el tiempo evaluado.
- La exportación obtiene el formato de los clips/plan que exporta. Continuar valida el hash de entrada incluyendo formato, por lo que no construye un plan existente bajo otra relación de aspecto.

### Persistencia y seguridad de evidencia

- `src/shared/build-plan.ts` guarda propuesta, búsquedas, candidatos y metadatos, muestras con tiempos y hashes, modelo/resultado de evaluación, fuente y recorte elegidos, métricas separadas de preview/fuente y archivo MP4 reducido para reproducción. El resumen incluye revisiones visuales terminadas y pendientes.
- `src/main/index.ts` valida hashes antes de entregar muestras o previews a la UI. Los archivos quedan dentro de las carpetas `build/stock-previews`, `build/stock-preview-cache` y `build/stock-cache` del proyecto de ensayo.
- No se persisten en el plan las claves, cabeceras, direcciones firmadas ni URLs de descarga. La clave Pixabay autorizada se leyó del `.env` local de 1B solo para el entorno de la instancia; el archivo no se copió ni modificó y no se incluyó en Git.

## Compatibilidad SIWC documentada

- La guía vigente de SIWC indica que Responses admite texto e imágenes cuando el modelo seleccionado las acepta, requiere `store:false` y `stream:true`, y no admite entrada de audio/vídeo en este flujo: [limitaciones de SIWC](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations).
- La documentación de modelos indica que el catálogo es por cuenta y se consulta antes de mostrar el selector: [modelos e inferencia SIWC](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference).
- La ficha oficial de GPT-6 Luna declara imagen como entrada admitida: [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna). La guía oficial muestra el formato Responses `input_image` con URL o data URL: [Images and vision](https://developers.openai.com/api/docs/guides/images-vision).
- El código respeta estos requisitos, pero la compatibilidad efectiva de la cuenta/modelo con las muestras de Cipher solo quedará confirmada por una respuesta SIWC real. Esa llamada todavía está pendiente; el build no inició inferencias.

## Verificación hasta ahora

Comprobado en esta sesión:

- `npx tsc --noEmit`: aprobado después de conectar los contratos, la interfaz y los IPC.
- `npm run test:director-contract`: 8/8 aprobadas.
- `npm run test:director-siwc`: 10/10 aprobadas, incluida una prueba simulada de imágenes etiquetadas y respuesta limitada a IDs permitidos.
- `npm run test:stock-selection`: 4/4 aprobadas.
- `npm run test:build-recovery`: 20/20 aprobadas en la ejecución final aislada. Incluye asignación, procedencia, formatos legacy, cortes FFmpeg/audio, recuperación/cancelación, caché Pixabay y escena pendiente cuando una búsqueda válida no devuelve candidatos, origen persistente, recuperación sin repetir dirección, cambio de formato rechazado en continuación, planes legacy, recortes proporcionales, validación de archivos y selección de otro candidato tras descarga corrupta.
- Build de Vite/Electron aislado: renderer, main y preload compilados en `C:\Users\John Benites\AppData\Local\Temp\cipher-1d-b-build-8490b28c411c420caeb65f03ec31d2d6`. El SHA-256 de `dist/index.html` se mantuvo `1D7A675E01AA3B60A22034BE181AD10C28133D6CEE7D0C19133FE09BFB79D860` antes y después.
- Arranque real de la build temporal con Electron 44.7.0: proceso PID 31776 activo. Se usó el ejecutable ya instalado en el worktree 1C-B porque `npm ci --ignore-scripts` dejó el binario Electron local sin instalar. No se modificó 1C-B. Se redirigieron stdout/stderr a `cipher-main.stdout.log` y `cipher-main.stderr.log` bajo la carpeta temporal. Tras el inicio: 0 apariciones de `EPIPE`/`broken pipe`, 0 de `UnknownVizError`, 0 excepciones/fatales y 0 coincidencias de patrones de credenciales.
- La instancia detecta el `projects-location.json` ya registrado en el `userData` del perfil local. La ventana está abierta; todavía falta una comprobación manual de pantalla inicial/cuenta y el ensayo dentro de Cipher.

Los tests de SIWC usan un mock de red; no demuestran capacidad visual de la cuenta real. Los cortes FFmpeg de orientación y proporción son pruebas aisladas; no demuestran conservación del sujeto en vídeos reales.

## Ensayo 1D-B pendiente

| Escena | Guion / intención | Consultas y candidatos de 1D-A | Resultado nuevo | Estado |
|---|---|---|---|---|
| S01 | «Dices que tienes potencial»; representar potencial con una acción visible justificable. | La evidencia permanente conserva dos búsquedas históricas de ensayo y seis candidatos. | No consultado en 1D-B. | Pendiente de propuesta/modelo y revisión. |
| S06 | «Mejumi lo tiene todo, talento, potencial y reconocimiento»; talento/reconocimiento sin inventar premio o género. | Dos búsquedas y seis candidatos anteriores. | No consultado en 1D-B. | Pendiente. |
| S11 | «Te lo dices aquí misma para poder sentirte cómoda»; autodiálogo. | Dos búsquedas y seis candidatos anteriores. | No consultado en 1D-B. | Pendiente. |
| S21 | «Llevarse al límite una y otra vez»; esfuerzo repetido como ilustración. | Dos búsquedas y seis candidatos anteriores. | No consultado en 1D-B. | Pendiente. |
| S23 | «Dejes de sentirte cómoda pensando en lo que podrías llegar a ser»; acción visible para posibilidad/futuro sin cascadas por coincidencia textual. | Dos búsquedas y seis candidatos anteriores. | No consultado en 1D-B. | Pendiente. |

La evidencia de 1D-A se usará como línea base. Como no conservó los vídeos originales ni URLs de descarga y su caché de respuestas estaba ligada a otra carpeta de proyecto, se verificará si la caché local vigente puede reutilizarse antes de solicitar resultados nuevos. El presupuesto permitido para nuevas búsquedas de esta primera ronda es como máximo dos por escena y tres candidatos por respuesta.

Para probar ambos formatos hace falta un proyecto temporal 9:16 con fuentes horizontales y otro 16:9 con fuentes verticales, además de una fuente que coincida ya con el formato. Ninguno de estos proyectos se ha creado todavía. No se ha tocado `aaa`.

## Criterios de aceptación

| Criterio | Estado |
|---|---|
| Propuesta con contexto, elemento visible, relación literal/metafórica y justificación; metáforas no presentadas como hechos | Código y pruebas de contrato; resultado real pendiente. |
| Solicitudes SIWC con imágenes del modelo seleccionado y validación estricta de IDs/intervalos/recortes | Contrato simulado aprobado; llamada real y cuenta pendiente. |
| Consultas/candidatos y evaluación por metadatos trazables en la UI | Código implementado; no visto aún en ejecución real. |
| Evaluación visual automática, selección, rechazo o pendiente | Código implementado y mock aprobado; decisión real pendiente. |
| Revisión manual opcional solo para escenas dudosas | Código implementado; no probado manualmente en la ventana. |
| Intervalo 2–3 s verificado contra la fuente y recorte proporcional | Pruebas FFmpeg y guardas de código aprobadas; contenido en movimiento pendiente. |
| Playback preview del tramo elegido | Código implementado; reproducción real desde Cipher pendiente. |
| Selector único, formato guardado/fijado, cambio mediante versión nueva y planes legacy ambiguos | Código y pruebas de contrato; flujo visual manual pendiente. |
| 9:16 y 16:9 con fuentes contrapuestas, formato coincidente, guardar/reabrir/continuar | Pruebas sintéticas parciales de recorte; recorrido real de proyectos pendiente. |
| 5 escenas S01/S06/S11/S21/S23, límites y evidencia de Pixabay | Sin llamadas nuevas en 1D-B; pendiente del proyecto de ensayo. |
| Calidad editorial, conservación del sujeto en todo el clip, no repetir escenas y playback real | Pendiente. La inspección de fotogramas no prueba movimiento ni sujeto durante toda la reproducción. |
| Audio principal, mezcla por tiempo, recuperación y clips Original ya terminados | No se cambiaron las reglas; la suite de recuperación pasó. Aceptación integral no repetida para evitar modificar `aaa`. |

## Bloqueos y siguiente paso

El único bloqueo para completar la aceptación manual es preparar un proyecto temporal separado con el material de prueba. La build está abierta y no hay errores de inicio. Se debe confirmar primero la pantalla inicial y el estado del proveedor/modelo, sin abrir ni cambiar `aaa`. Después se creará el proyecto de ensayo separado y se realizarán como máximo las consultas permitidas, registrando cada interacción, muestra, bytes y tiempos. Hasta que ese recorrido real termine, 1D-B y la calidad visual de Stock siguen pendientes.


## Actualización de verificación — 11 de octubre de 2026

- Tras revisar la ruta de recuperación, se corrigió el caso en que un proveedor configurado responde correctamente pero sin candidatos: la escena queda marcada como revisión pendiente, conserva la consulta/evidencia y permite una reformulación explícita limitada a una ronda adicional. Los fallos de credenciales y red no se etiquetan como consultas vacías.
- Pruebas posteriores al ajuste: TypeScript aprobado; recuperación 20/20; contrato 8/8; SIWC simulado 10/10; selección Stock 4/4; git diff --check aprobado.
- Build aislado actualizado en C:\Users\JOHNBE~1\AppData\Local\Temp\cipher-1d-b-verified-2c8ea5312491444d9fdfb5745e785c61. npm run build terminó con código 0: 1603 módulos del renderer, 136 del proceso principal y 1 preload. El SHA-256 de dist/index.html en el worktree fue idéntico antes y después: 1D7A675E01AA3B60A22034BE181AD10C28133D6CEE7D0C19133FE09BFB79D860.
- Se abrió la build con Electron 44.7.0 y se observó un proceso con título CIPHER Studio; al revisar de nuevo, el proceso ya no estaba activo. El stdout/stderr capturado quedó vacío y retenido por el proceso de lanzamiento; no se atribuye todavía a una causa de código, usuario o plataforma. Falta confirmar la pantalla y el motivo del cierre en una sesión estable.
- La instancia se lanzó con el userData predeterminado de Windows. Allí existe projects-location.json, pero no se encontró el almacén SIWC cifrado. No se afirmará que sea el mismo perfil conectado previamente. El proyecto aaa-1791645028712 sigue en su carpeta conocida y no se abrió ni modificó.
- La clave Pixabay autorizada se pasó únicamente como variable de entorno del proceso; nunca se imprimió ni escribió en los logs o al repositorio. Esta sesión aún no consultó Pixabay ni SIWC, no descargó medios ni creó un proyecto 1D-B.
- dist/index.html, el archivo local protegido, mantuvo su hash. No se creó commit ni se publicó la rama.

La prueba manual queda pendiente de identificar y abrir la sesión que conserva el perfil SIWC anterior. Después se requiere el proyecto de prueba separado, la comparación real de S01/S06/S11/S21/S23 y la validación de playback/formatos. El soporte y uso de HTTP Range sigue sin probarse; la ruta actual mide y limita el preview, pero descarga la rendition pequeña completa para muestrear candidatos.
## Actualización de perfil SIWC y arranque explícito — 11 de octubre de 2026

Esta actualización corrige el alcance de la observación anterior sobre el perfil predeterminado. El registro previo solo describía un intento distinto: esa instancia usó el `userData` predeterminado y no encontró el almacén SIWC. No era evidencia de que la sesión usada en las pruebas 1C-B se hubiera perdido.

- El informe de 1C-B identifica el perfil conectado y reconectado en Windows como `C:\Users\John Benites\AppData\Local\CipherStudio\siwc-probe-1c-b-20261010`. En esta comprobación existe `siwc\profile-store.bin` (4.249 bytes, mismo tamaño que después de la reconexión registrada en 1C-B) y existe `projects-location.json`. Solo se consultaron metadatos del archivo cifrado; no se leyó ni copió su contenido.
- `projects-location.json` apunta a `C:\Users\John Benites\AppData\Local\Temp\cipher-siwc-auth-probe-20261010\cipher-studio\proyectos`, cuya carpeta existe y contiene el directorio conocido `aaa-1791645028712`. No se abrió ni modificó `aaa` durante 1D-B.
- La build corregida de 1D-B abierta es `C:\Users\JOHNBE~1\AppData\Local\Temp\cipher-1d-b-verified-2c8ea5312491444d9fdfb5745e785c61`, compilada desde este worktree tras las pruebas enumeradas arriba; usa Electron 44.7.0. Se inició con el argumento explícito `--user-data-dir` apuntando al perfil anterior y con el directorio de trabajo igual a la carpeta de esta build. La línea de proceso de Windows confirma ambos argumentos.
- La ejecución actual quedó registrada bajo `C:\Users\John Benites\OneDrive\Documents\ChatGPT\Cipher — Reinicio\evidence\1d-b-runtime\20261011-085942`: `launch-record.txt`, `process-observations.log`, `cipher.stdout.log` y `cipher.stderr.log`. El PID 20848 conservaba el título `CIPHER Studio` en las seis observaciones entre 13:59:45Z y 14:00:00Z. En la revisión posterior seguía siendo el proceso con el que se inició la instancia.
- La salida indica que no se encontró `.env`; no se pasó una clave Pixabay a esta ejecución y no hay `PIXABAY_API_KEY` en el entorno de lanzamiento consultado. La build no contiene `.env`. Por ello todavía no se hicieron búsquedas ni evaluación visual real en esta ventana.
- Chromium informa errores de acceso al crear/mover su caché y un aviso de inicialización de su base DIPS; aun así la ventana se mantuvo abierta. La traza actual no contiene `EPIPE`, `UnknownVizError`, excepción no capturada ni error fatal, y el escaneo de registros no encontró patrones de credenciales. `electron-debug.log` no llegó a crearse; stdout/stderr están retenidos en los archivos citados.
- Los errores de caché aparecen también en el intento anterior con el perfil predeterminado, que luego no estaba activo. Como la ejecución actual sigue estable, esos mensajes no demuestran por sí solos la causa de aquella ausencia de proceso ni un fallo SIWC. La cuenta/modelo visibles en la ventana quedan pendientes de confirmación manual.

No se inició inferencia, búsqueda, descarga ni construcción; tampoco se creó un proyecto 1D-B en esta sesión. Las pruebas de cinco escenas y ambos formatos siguen pendientes. La ruta de preparación de muestras obtiene la rendition pequeña completa; las descargas parciales HTTP Range siguen sin demostrarse.

- Comprobación adicional a 14:05:35Z: PID 20848 continuaba vivo con título CIPHER Studio y argumentos del perfil verificados; el total de EPIPE/UnknownVizError seguía en cero. La confirmación visual del estado de cuenta/modelo continúa pendiente.

## Estado más reciente — Solo planificar y prueba Stock individual preparada — 11 de octubre de 2026

Se verificó el plan creado por el usuario en el proyecto temporal `aaaaa-1791728930733`:

- ID `8d2554fb-8e6e-4e9a-accf-631ea89fe6ac`, revisión 1, estado `ready`; formato fijado 9:16, 1080×1920; mezcla 30 % Original / 70 % Stock / 0 % IA; 28 escenas (19 Stock, 9 Original), ningún medio completado.
- El registro del plan contiene exactamente una dirección vinculada a su ID y revisión: `chatgpt`, modelo solicitado y devuelto `gpt-6-luna`, completada el 11 de octubre de 2026 entre 14:32:33 y 14:33:18 UTC. Esta ejecución sí hizo la inferencia de texto necesaria para planificar. No hay inferencia visual, búsqueda Pixabay ni descarga de candidatos.
- S01 (3 s Stock) guarda la frase «Dices que tienes potencial», la metáfora de una semilla en la mano frente a tierra vacía y la consulta `hand holding seed empty soil close up`. La escena permanece pendiente, sin búsqueda, revisión ni intento de medios. Plan SHA-256 `0C2D3079892EB412DBB81BE91E4DEE0D63AC5FD9D0C4425FB1F33091893C3871`; `project-state.json` SHA-256 `471A53DFA09A3CC7C55B26EC898D194A4250400A81B3C961299BA1B18A75D6C8` al tomar la referencia.
- La referencia sanitizada está fuera de `Temp` en `evidence/1d-b-runtime/single-scene-prepare-20261011/plan-only-baseline.json`; no contiene ruta del vídeo, cuenta ni credenciales.

La nueva acción `scene-only` usa el mismo plan/revisión, no llama otra vez al director y procesa solo la escena elegida. Guarda como máximo el clip de esa escena en los artefactos del plan; no envía clips a la timeline ni ejecuta otras escenas. Las escenas restantes continúan pendientes. Si existe evidencia/intento previo de esa escena, la ruta rechaza repetir búsqueda/evaluación.

### Pruebas y build

- `npx tsc --noEmit`: aprobado.
- `npm run test:build-recovery`: 21/21 aprobadas, incluida la ejecución de una sola escena y el rechazo de una revisión obsoleta.
- `npm run test:director-siwc`: 10/10 simuladas; `npm run test:stock-selection`: 4/4.
- La build correcta, desde el directorio temporal, terminó con código 0 en `C:\Users\John Benites\AppData\Local\Temp\cipher-1d-b-single-scene-20261011-094730`. Los 48 archivos fuente copiados coincidieron en SHA-256; el renderer contiene el nuevo botón y el proceso principal contiene `scene-only`. La copia no incluye `.env` ni `project-state.json`. Sus manifiesto y logs se conservaron fuera de `Temp` en la carpeta de evidencia.
- `git diff --check -- . ':(exclude)dist/index.html'` pasó. El archivo `dist/index.html` sigue modificado; no se ha tocado después del intento documentado abajo.

### Artefacto local y estado de la ventana

El primer intento de compilación se ejecutó por error desde el worktree y escribió `dist/index.html`. Antes de este intento existía un cambio local protegido en ese archivo. La revisión automática rechazó mi intento de restaurarlo desde HEAD, con la razón explícita de que podía destruir un cambio local; no intenté otra vía. El hash actual es `D48253D1C57699AD76D8AC5E703126E1264B9BAB42820139198912106944D5BC`. Las copias temporales inspeccionadas tienen otros hashes (26CE… y 881A…); ninguna coincide con el hash anterior documentado en informes y no se ha seleccionado ninguna como sustituto. La recuperación exacta requiere una copia original verificable o autorización explícita para usar una de esas versiones.

La ventana activa PID 30272 sigue abierta desde la build anterior `cipher-1d-b-launch\20261011-091337-5e55c207`, con el perfil SIWC indicado. No inicié una segunda ventana sobre el perfil. El botón nuevo no está en esa build. Todavía no se iniciaron búsquedas Pixabay, revisión visual SIWC ni recortes de esta prueba. Para pasar a la ejecución manual hace falta cerrar normalmente la instancia anterior, verificar el estado del artefacto local y luego abrir la build temporal correcta con el mismo perfil.

## Addendum — primera búsqueda y evaluación visual real de S01 — 11 de octubre de 2026

Este addendum actualiza el estado de la sección anterior, que era una referencia tomada antes de pulsar «Evaluar solo esta escena Stock». No se creó otro plan ni se modificó aaa.

### Resultado real guardado

- El plan sigue siendo 8d2554fb-8e6e-4e9a-accf-631ea89fe6ac, revisión 1, formato 9:16, 1080×1920. El hash actual de build/plan.json tras el primer intento es 10F284D02183A163837C120D0572B0C9F5E1534D1113837204DD3FC4B5F9D030. El estado global quedó incomplete; S01 está blocked, los otros 27 clips siguen pendientes y no existe clip final de S01.
- Se hizo una búsqueda real de Pixabay: hand holding seed empty soil close up, codificada como hand%20holding%20seed%20empty%20soil%20close%20up. Una solicitud, sin caché, respuesta de 4.112 bytes en 398 ms, 500 resultados reportados, primera página, orden popular, per_page=3, SafeSearch habilitado.
- Los tres candidatos recibidos fueron: pixabay:189018 (“lipstick, make up, bride”), pixabay:26493 (“colours, pattern, texture”) y pixabay:163333 (“dandelion, blossom, bloom”; etiquetas incluyen semillas voladoras). Los tres quedaron pending-review por metadatos débiles. El primero y el segundo contradicen la propuesta; el diente de león permite una metáfora posible, pero no prueba la semilla descrita.
- La evaluación visual automática real usó ChatGPT / gpt-6-luna, el mismo modelo solicitado y devuelto; duró 6.162 ms de servicio y registró 8.618 tokens de entrada, 152 de salida, 8.770 en total. Respuesta: pending, sin candidato, intervalo ni recorte elegido. La razón guardada dice que las muestras mostraron dientes de león, maquillaje y patrones abstractos, y que no pudo respaldar suficientemente la pertinencia del diente de león ni su permanencia en el encuadre durante el intervalo.
- Se usaron 27 fotogramas: nueve por candidato, sobre tres intervalos de 3 s de cada fuente; tres muestras por intervalo en +0,45, +1,50 y +2,55 s. Intervalos revisados: 189018 en 0,00 / 5,55 / 11,10 s; 26493 en 0,00 / 35,38 / 70,76 s; 163333 en 0,00 / 19,39 / 38,78 s. Las imágenes son muestras fijas de 810×480, no una comprobación de reproducción.
- Se descargaron las tres renditions pequeñas de vista previa y se generaron las 27 muestras. No se descargó ninguna fuente completa (sourceDownloaded=false), no se hizo recorte final, no se insertó nada en la timeline y el usuario no ha aprobado candidato alguno.
- La evidencia sanitaria permanente —sin claves, cabeceras, cuenta ni URLs— quedó en evidence/1d-b-runtime/single-scene-prepare-20261011/s01-initial-visual-evaluation/: evidence.json, tres previews MP4 y 27 JPEG. Hash del manifiesto: 5368848325C69538F0A7706EECCBAFE89D6CBA45828269FD4E30397BF94D2652.

### Causa de la desaparición y recuperación

- El selector de prueba solo incluía escenas sin stockVisualReview y sin registros stockSearches; por eso S01 desapareció al guardar su primer intento y quedó visible en «Decisiones visuales guardadas».
- El botón anterior de reformulación guardaba la consulta, pero no iniciaba la búsqueda. Luego el runner rechazaba toda escena con búsqueda, revisión o intento de medios anterior. En conjunto, la recuperación quedaba bloqueada aunque el estado de la escena estuviera pendiente.
- Los registros prueban que la consulta se envió completa, quedó asociada a S01 y no fue una respuesta de caché ni de otra escena. La consulta era muy específica en composición; sin embargo, no puede atribuirse todo el fallo a esa especificidad: Pixabay informó 500 coincidencias y devolvió solo los tres primeros resultados en orden de popularidad, con señales de metadatos débiles. No hay evidencia de corrupción de codificación o asociación.
- Corrección local en 1D-B: la revisión archivada sigue visible con el intento y búsquedas previos; solo reaparece la prueba individual después de guardar una consulta inédita; el botón aclara que guardar no busca y que luego debe evaluarse S01; el runner permite esa repetición solo si la consulta está inédita y todos los intentos anteriores terminaron específicamente en STOCK_REVIEW. Los errores ajenos y escenas completadas conservan la protección existente.
- El límite de esta escena es dos consultas distintas en total y hasta tres candidatos por consulta. Ya se usó una consulta, por lo que queda una. La alternativa propuesta, aún no enviada, es seedling emerging from soil: conserva la metáfora de potencial como crecimiento inicial y reduce los detalles de composición. La primera respuesta permanece intacta como historial.

### Verificación del arreglo y siguiente paso manual

- npx tsc --noEmit: aprobado.
- npm run test:build-recovery: 22/22; incluye reintento explícito de una sola escena, conservación del primer registro y escenas vecinas pendientes.
- npm run test:stock-selection: 4/4; git diff --check: aprobado.
- Build temporal autónomo: C:\Users\John Benites\AppData\Local\Temp\cipher-1d-b-s01-recovery-20261011-132015; las 48 fuentes coinciden con el worktree y npm run build terminó con código 0. Los bundles incluyen las acciones de recuperación. No se copió .env ni project-state.json; la build no depende del dist/index.html del worktree.
- El dist/index.html local no se tocó; conserva el hash D48253D1C57699AD76D8AC5E703126E1264B9BAB42820139198912106944D5BC. El incidente previo permanece documentado en dist-index-incident.md.
- La build corregida todavía no se ha abierto. Tras cerrar normalmente la ventana anterior y reabrir con el mismo perfil SIWC y la ubicación registrada, el recorrido será: «Escenas que necesitan atención» → reemplazar la consulta por seedling emerging from soil → «Guardar reformulación» → selector S01 → «Evaluar solo esta escena Stock». Esto no crea plan ni repite dirección; como máximo enviará una búsqueda Pixabay con hasta tres resultados y su evaluación visual. No se elegirá manualmente ningún candidato sin evidencia suficiente.
## Addendum — diagnóstico del recorrido normal y alternativas automáticas — 11 de octubre de 2026

### Estado y límites de esta revisión

Este addendum actualiza el «siguiente paso manual» de la sección anterior: posteriormente se abrió la build temporal de recuperación y se ejecutaron la segunda búsqueda y evaluación real de S01. Esa ejecución pertenece a la build anterior a los cambios descritos aquí; no se usó para afirmar que la corrección actual ya funciona en la ventana.

- Se revisó el worktree `C:\graphify\_worktrees\cipher-1d-b-stock-visual-20261010`, rama `work/reinicio-1d-b-stock-visual-20261010`, base `b1a771abbce5fa43f8dceefe5809fd1aede0c83d`. Se conservaron todos los cambios locales existentes.
- El proyecto `aaaaa-1791728930733`, plan `8d2554fb-8e6e-4e9a-accf-631ea89fe6ac`, revisión 1, sigue en 9:16 (1080×1920). El SHA-256 actual de `build/plan.json` es `0742654BC9ACED8B7C9FB44A728104BA0096871FB0DC5EC72F8A9B8A665751BC`, igual al registrado antes de esta revisión. No se modificaron proyectos, planes, medios ni archivos de `aaa` o `aaaaa`.
- No se hicieron llamadas a Pixabay, SIWC ni otros servicios durante esta revisión. Las pruebas sustituyen las respuestas HTTP y visuales por fixtures locales; no vuelven a planificar ni evalúan otra vez S01. El montaje de S01 continúa pendiente y no tiene clip final.

### Recorrido y datos que usa la revisión visual

- El botón «Construir montaje» llama a `handleBuildIATimeline('new')`: `BuildRunner` dirige las escenas que aún no tienen dirección y luego llama al mismo `prepareScene` que usa «Evaluar solo esta escena Stock». Esta última ruta selecciona `scene-only`, valida el ID/revisión del plan, omite la dirección y prepara solo la escena seleccionada. Antes de este ajuste, ambas rutas compartían búsqueda, muestras, revisión y recorte; el defecto era que una decisión visual pendiente/rechazada terminaba la preparación después de una consulta.
- Antes de esta corrección, el evaluador recibía el guion completo, texto de la escena, hasta dos segmentos anteriores y dos posteriores, la propuesta ilustrativa original, el formato fijado y duración de clip, metadatos de hasta tres candidatos, sus intervalos/encuadres y muestras JPEG etiquetadas. No recibía `visualIntent` ni la consulta de búsqueda de esa ronda: estaban guardadas en el plan y el registro de búsqueda, pero no cruzaban el límite de inferencia.
- Ahora el contrato visual incluye `visualIntent` y `searchQuery`; la revisión guardada conserva también `searchQuery`. El evaluador recibe título/etiquetas, dimensiones y duración, opciones de intervalo/recorte y las muestras de imagen. No recibe URLs del proveedor, rutas locales ni credenciales. El orden/score y motivos de evaluación por metadatos se conservan en la evidencia de búsqueda, pero no se presentan como evidencia visual. Además del guion y el contexto cercano no se envía un resumen separado de otras propiedades del proyecto.
- Por candidato se ofrecen hasta tres ventanas de 2–3 s (inicio, centro aproximado y final). Se muestrean tres tiempos dentro de cada ventana y cada JPEG muestra las alternativas de recorte disponibles en un panel. El evaluador compara hasta 27 imágenes etiquetadas por consulta (tres candidatos visuales × tres ventanas × tres tiempos), observa fotogramas y no el movimiento completo. Devuelve IDs de candidato, ventana y recorte. Cipher valida que pertenezcan al lote, crea una vista previa de reproducción y solo entonces descarga la fuente para cortar y adaptar al formato fijado. La inspección de muestras no demuestra la reproducción del recorte final.
- La propuesta se trataba como una comparación editorial, no como una validación de cada campo; sin embargo, la segunda razón de rechazo de S01 demuestra que en la práctica se exigió el detalle de una semilla sostenida en la palma. El prompt ahora declara que la propuesta es ilustrativa y que detalles opcionales de composición no son requisitos, pero mantiene que la pertinencia debe estar respaldada por lo visible. Ni la consulta ni las etiquetas bastan por sí solas para elegir.

### Evidencia existente de S01

- La escena es `8d2554fb-8e6e-4e9a-accf-631ea89fe6ac-s00001`, con el texto «Dices que tienes potencial». La intención registrada es contrastar el potencial afirmado con la duda sobre si empieza a hacerse concreto. La propuesta no cambió tras la reformulación: «Una persona contempla una semilla en la palma de su mano»; objetivo visible «Primer plano de una semilla sostenida frente a tierra vacía»; relación metafórica; la semilla representa una posibilidad que aún no ha crecido. La consulta actual guardada es `seedling emerging from soil`.
- Se conservan dos búsquedas Pixabay reales, ambas sin caché, página 1, orden popular, SafeSearch y hasta tres candidatos: `hand holding seed empty soil close up` (500 resultados informados, 4.112 bytes, 398 ms) y `seedling emerging from soil` (500, 4.089 bytes, 386 ms). Los candidatos del primer lote fueron 189018 (maquillaje), 26493 (patrones/colores) y 163333 (diente de león); el segundo, 23 (bosque), 260395 (germinar/crecer) y 22983 (germinación). No hay una tercera búsqueda.
- El archivo histórico no guardaba un campo directo `searchQuery` dentro de cada revisión. Aun así, la relación de ambas rondas se verifica cruzando los tres IDs de candidatos de cada revisión con los IDs de sus registros de búsqueda: la primera corresponde únicamente a la consulta de la semilla en la mano y la segunda a la del brote. El cambio actual registra esa relación explícitamente para evaluaciones futuras, sin completar retrospectivamente los metadatos antiguos.
- La segunda revisión real fue de ChatGPT, modelo solicitado y devuelto `gpt-6-luna`, y duró 6.602 ms. Recibió 27 muestras de tres candidatos, cada uno con intervalos 0–3 s, una ventana intermedia y una cercana al final; ninguna elección de candidato, intervalo o recorte fue devuelta. El motivo guardado dice que no se puede confirmar «una semilla sostenida en la palma» ni su presencia consistente durante el intervalo. Esto no concuerda con la consulta reformulada: mantuvo el requisito opcional de la propuesta anterior.
- Las muestras del candidato Pixabay 260395 incluyen la ventana 18,86–21,86 s, con tiempos 19,31, 20,36 y 21,41 s; el panel presenta izquierda/centro/derecha. La revisión registrada no eligió esa ventana ni un recorte. La inspección previa de esos fotogramas muestra el brote en la columna derecha durante la muestra central, con suelo antes y un brote más desarrollado después. Es una posible metáfora de crecimiento, no una aprobación: el recorte no se reprodujo y no se comprobó que el sujeto/acción permanezca adecuado durante todo el clip. Las dos revisiones siguen pendientes y no existe clip final de S01.
- La evidencia sanitaria de esta ronda permanece en `evidence/1d-b-runtime/single-scene-prepare-20261011/s01-retry-round-2-20261011/round-2-samples-manifest.json` y su carpeta `frames`; no contiene claves. Las muestras y el montaje existente no se regeneraron.

### Corrección de ejecución automática

- `prepareScene` procesa las consultas dirigidas secuencialmente. Solo pasa a la siguiente alternativa guardada cuando la búsqueda produjo una respuesta válida vacía/sin candidato elegible o la revisión visual devolvió `reject`/`pending` (también cuando no se pudieron preparar muestras). No repite automáticamente ante fallos de conexión, credenciales, límite, evaluación técnica o respuesta obsoleta.
- Se respetan como máximo dos consultas distintas por escena en total, descontando las ya registradas; cada proveedor devuelve como máximo tres candidatos por consulta y se muestran como máximo tres candidatos en cada evaluación. Así, hay como máximo dos evaluaciones visuales por escena, sujetas al límite existente de 180 segundos por escena. Al agotar alternativas sin material suficiente, S01 permanece Stock pendiente con sus registros; no se inserta Original como sustitución.
- Las rondas visuales anteriores se archivan en `stockVisualReviewHistory`, la consulta actual queda vinculada a su revisión, y cada búsqueda conserva sus candidatos/orden/metadatos. `BuildRunner` continúa validando los clips completos y solo llama al preparador para escenas pendientes; al reabrir, ahora permite procesar una consulta dirigida aún no buscada y mantiene el límite restante. Si no queda ninguna alternativa, conserva el estado pendiente y no repite llamadas.
- Formato, duración planificada, mezcla por tiempo y audio principal siguen siendo propiedad del plan y Cipher. El evaluador solo escoge entre candidatos, intervalos y recortes suministrados. No hay ruta de sustitución silenciosa a Original.

### Verificación y alcance pendiente

- `npx tsc --noEmit`: aprobado.
- `npm run test:build-recovery`: 24/24 aprobadas. Incluye búsqueda alternativa tras rechazo, conservación de la revisión anterior, reanudación de una alternativa guardada con el preparador real y fixtures de Pixabay/vídeo sintético; no es aceptación de la UI ni llamadas reales.
- `npm run test:director-siwc`: 10/10; `npm run test:director-contract`: 8/8; `npm run test:stock-selection`: 4/4. Las comprobaciones son simuladas/locales.
- No se abrió una build nueva ni se hizo una inferencia real posterior a la corrección. La ventana/build previa no contiene estos cambios. No se tocó `dist/index.html`, no se creó commit y no se publicó nada.
- La calidad general de Stock sigue sin demostrarse. S01 requiere una futura revisión en la nueva build para comprobar el efecto del contexto transmitido, la selección del candidato/intervalo/encuadre y la reproducción real. Para aceptación del recorrido normal, propongo una prueba en proyecto separado, nunca en `aaa` o `aaaaa`, con el fragmento de 5 s autorizado, formato 9:16, Gráficos/Transiciones en 0 y mezcla solicitada 70 % Stock / 30 % Original. El plan debe mostrar antes de construir la asignación viable más cercana (para 5 s, 3 s Stock + 2 s Original). Ejecutar una sola construcción desde «Construir montaje» y registrar dirección, consultas, evaluaciones, tiempo total, fuentes y reproducción. Si el primer candidato funciona, no forzar rechazo; la prueba demuestra el fallback solo si una alternativa real resulta rechazada y la segunda se evalúa dentro del límite. No ejecutar esta prueba hasta autorizar las llamadas externas y los clics manuales correspondientes.


## Actualización autoritativa — comparación final de S01, S03 y S05 — 12 de octubre de 2026

Esta sección actualiza el estado de la comparación y prevalece sobre las notas anteriores que la describían como no iniciada o todavía pendiente de preparar. No se cambió código funcional en este cierre, no se hizo commit ni push.

### Base, preservación y alcance

- Worktree: C:\graphify\_worktrees\cipher-1d-b-stock-visual-20261010, rama work/reinicio-1d-b-stock-visual-20261010, base b1a771abbce5fa43f8dceefe5809fd1aede0c83d. Se conservaron los cambios locales, incluido el dist/index.html preexistente, cuyo hash protegido permanece D48253D1C57699AD76D8AC5E703126E1264B9BAB42820139198912106944D5BC.
- La comparación se guardó en una copia de prueba: proyecto dddd-1d-b-review-20261012, plan 18050951-d6b1-4eee-a180-1bbcdf2b4e3c, revisión 1, 9:16, 1080×1920, 30 fps, 12,9 s. El original dddd-1791837309725 y sus medios no fueron abiertos ni modificados en este ensayo.
- Se conservaron los resultados como clips laterales de revisión por escena; no son clips añadidos a la timeline ni una exportación de Cipher. La copia de prueba conserva seis clips de timeline y su huella coincide con project-state.json.bak (0A0C402D…FEB677). Los tres sidecars cotejan con los hashes guardados en el plan.
- El plan de la copia ahora muestra estado complete por sus decisiones de escena; esto no significa que se aceptó editorialmente la comparación ni que se exportó un montaje nuevo. La timeline no recibió los sidecars.

### Aclaración del candidato S01

Para S01 el modelo eligió pixabay:11606. El clip muestra manos picando ingredientes (ajo/cebolla) en una mesa. El registro del modelo dice que lo aprobó porque cortar ingredientes sería una metáfora de practicar una habilidad. Esa relación con «Dices que tienes potencial» necesita inferir un puente poco visible; no se entiende de manera inmediata. Por tanto, S01 queda como fallo editorial / pendiente, aunque la respuesta del modelo diga approved. No se fuerza su aprobación y no se buscó otra alternativa.

pixabay:28042 (persona caminando por un sendero) se inspeccionó después como alternativa posible dentro de las muestras ya guardadas. No fue la elección del modelo, no se generó una evaluación adicional y no se aprobó para S01. El mismo ID sí fue la elección del modelo en S03; esa selección de S03 está vinculada a su propio planSceneId, consulta y revisión. pixabay:110734 tampoco fue la elección de S01.

### Comparación para reproducir con la narración

El artefacto reproducible, con el audio maestro original copiado sin recodificar, es:

C:\Users\John Benites\OneDrive\Documents\ChatGPT\Cipher — Reinicio\evidence\cipher-1d-b-stock-final-adjustment-20261012\comparison-run-20261012\final-review\dddd-1d-b-comparison-with-original-narration-v2.mp4

SHA-256: 43CABD92E188D01CC488241BB1F32D10903F00BA4D8F5D7CB1D350D3207E953A; 12.241.965 bytes; 12,9 s; 1080×1920 a 30 fps; tiene video y audio. Es un armado de audición fuera de Cipher con los tres sidecars Stock y los dos clips Original existentes, siguiendo el orden de escenas del plan. No se guardó sobre la timeline ni sobre el montaje original.

| Escena y tiempo en la audición | Guion | Búsqueda guardada; candidatos relevantes | Elección del modelo e intervalo | Resultado actual |
|---|---|---|---|---|
| S01, 00:00–00:02,967 | «Dices que tienes potencial.» | person preparing to practice a skill (respuesta de búsqueda en caché): pixabay:11606 ingredientes; pixabay:28042 caminante; pixabay:110734 deporte/agua. | Eligió pixabay:11606; fuente 17,700–20,667 s, recorte center, 2,966 s. Dos muestras del mismo recorte: 18,145 y 20,222 s. | Fallo editorial/pending. El ajo picado solo representa “practicar una habilidad” mediante una asociación indirecta. El encuadre y los archivos son técnicamente reproducibles, pero eso no vuelve pertinente el contenido. pixabay:28042 fue solo una alternativa inspeccionada, no seleccionada. |
| S03, 00:04,967–00:07,933 | «Cuando te vas a dar cuenta de que tener potencial para algo, …» | writing a goal then taking action (caché): pixabay:185092 libro/viento; pixabay:28042 caminante; pixabay:43459 estudiante escribiendo. | Eligió pixabay:28042; fuente 8,197–11,164 s, recorte center, 2,967 s. Muestras a 8,642 y 10,719 s. | Selección del modelo; reproducción editorial pendiente. La persona caminando hacia delante por un sendero es una metáfora simple de pasar de capacidad a acción, aunque genérica. En las dos muestras el sujeto permanece visible. |
| S05, 00:09,933–00:12,900 | «Este es una de las lecciones más importantes en YouTube.» | creator speaking to camera video lesson (caché): pixabay:164381 cámara/creador; pixabay:24496 cámara de video; pixabay:24497 cámara analógica. | Eligió pixabay:164381; fuente 0–2,967 s, recorte center, 2,967 s. Muestras a 0,445 y 2,522 s. | Selección del modelo; reproducción editorial pendiente. Se ve una persona en la pantalla LCD y la cámara que la filma, una representación directa de compartir una lección ante cámara. Las dos muestras conservan ambos elementos. |

S02 y S04, entre esas escenas, son los clips Original existentes y mantienen el contexto narrado. Los tiempos indicados son posiciones en el archivo de audición, no offsets del video fuente Stock.

### Llamadas, tokens y tiempos

- Tres llamadas reales de evaluación visual SIWC a ChatGPT / gpt-6-luna, una por cada escena; cero nuevas búsquedas de Pixabay por red, cero nuevas planificaciones/direcciones. Las tres búsquedas guardadas tuvieron cacheHit=true y aportaron tres candidatos cada una.
- Tokens informados por las respuestas: S01 14.719 entrada + 358 salida = 15.077; S03 14.494 + 257 = 14.751; S05 14.656 + 227 = 14.883. Total: 43.869 entrada + 842 salida = 44.711 tokens.
- durationMs de las revisiones —calculado en el runtime con performance.now()—: S01 15 266 ms; S03 7 973 ms; S05 7 403 ms; suma 30 642 ms (30,642 s). Los intervalos ISO guardados en cada revisión suman 16 617 ms y los intentos de preparación de medios, calculados entre sus marcas ISO, suman 55 278 ms. Las tres métricas no concuerdan; el informe conserva cada medida con su origen y no atribuye la discrepancia a una causa no demostrada. Los intentos de medios incluyen preparación/recorte además de inferencia.
- El servicio devolvió conteo de tokens y duración; no devolvió cuota consumida, créditos ni importe monetario. Todas las vistas previas provinieron de caché. S01 y S05 reutilizaron el archivo fuente completo ya cacheado; S03 sí descargó su fuente completa (14.370.537 bytes, 2 509 ms). No se probó descarga parcial.

### Qué queda demostrado y qué no

- Código/fixtures: npx tsc --noEmit pasó; suites focalizadas: director-contract 8/8, director-siwc 11/11, stock-selection 4/4 y build-recovery 25/25; git diff --check -- . ':(exclude)dist/index.html' pasó. La build aislada Renderer/Main/Preload terminó correctamente en C:\Users\John Benites\AppData\Local\Temp\cipher-1d-b-stock-final-20261012-1dd2e322; no tocó dist/index.html.
- Ejecución real: tres evaluaciones visuales SIWC y las revisiones de solo escena se registraron en el proyecto de prueba. No se hizo una búsqueda nueva ni una dirección completa. Se verificaron los sidecars por SHA-256 y FFprobe: S01 2,966 s, S03 y S05 2,967 s; todos 1080×1920/30 fps. Son archivos de revisión, no una aceptación de construcción/exportación completa.
- Revisión visual acotada: S01 y S05 conservan los elementos centrales en las dos muestras exactas del recorte center; S03 conserva a la persona caminando en las dos muestras. Las muestras son fotogramas; no prueban por sí solas el movimiento entero ni la lectura editorial al oír la narración.
- Reproducción humana pendiente: escucha el archivo de audición completo. Decide especialmente si la relación S01 —potencial sobre ajo picado— se entiende sin explicación añadida. Luego valora si el caminante de S03 encaja con esa frase y si la cámara/pantalla de S05 corresponde naturalmente a “una de las lecciones más importantes en YouTube”. Hasta esa escucha, S03/S05 conservan la selección técnica del modelo, pero no deben llamarse aceptación editorial.
- La evidencia sanitizada queda en evidence/cipher-1d-b-stock-final-adjustment-20261012/comparison-run-20261012/final-review/comparison-summary-sanitized.json, junto a los logs de pruebas, fotogramas JPG y audición. No contiene claves, cabeceras, cuenta ni URLs de proveedor.

### Siguiente decisión

No se repitió ninguna evaluación ni búsqueda. El límite restante de S01 no es ya el recorte: es la débil relación editorial del candidato elegido. Con esta audición podemos decidir qué cambios guardar y qué limitaciones dejar pendientes. No se implementó Vibes, Canvas ni redistribución de fuentes; el futuro modo flexible queda como nota de planificación: compartir el plan entre Original, Stock, video IA y Visuales, con redistribución transparente solo cuando se autorice esa entrega.

## Actualización de respaldo — avance parcial 1D-B — 12 de octubre de 2026

Este estado se comprobó contra el plan guardado en el proyecto `aaaa-1791847935531`; documenta un avance parcial y no equivale a la aceptación completa de 1D-B.

### Estado persistido y recuperación de S04

- Proyecto `aaaa-1791847935531`, plan `6a808731-11b5-424a-a1be-eb497ae9711b`, revisión 1. El archivo actual `build/plan.json` tiene SHA-256 `F3BC1DAF257CFBC3960778890DA8AD0C0897CC856A186FA2083346677297DDEC`, `updatedAt=2026-10-13T00:52:39.440Z`. Duración fijada: 190,7 s a 30 fps; 9:16, 1080×1920. El reparto viable guardado es Stock 133,7 s / Original 57,0 s (70/30); la mezcla exacta solicitada (133,5/57,2 s) queda documentada como incompatible con clips completos de 2–3 s.
- Los estados del archivo del plan siguen en 18 `complete`, 12 `blocked`, 1 `failed` y 33 `pending` (64 escenas). Las 18 completas son 9 Original y 9 Stock; suman 27,0 s Original y 26,8 s Stock, 53,8 s de medios completados en total. Esto no constituye un montaje completo.
- S04 quedó recuperada en el mismo plan tras validar la decisión guardada: Pixabay `130646`, ventana fuente 16,64–19,64 s, recorte `center`; salida H.264 1080×1920, 90 fotogramas/3,000 s, SHA-256 `fe3277159e8c8c4fe421606bac7b553cb26675b94f6d723bf45dbe05825f07ed`. FFmpeg decodificó el MP4 completo y tres comparaciones de fotogramas (0,1; 1,5; 2,8 s) conservaron sujeto y encuadre. La operación incorporó solo el resultado validado, mantuvo la revisión 1 y conservó sin cambios los otros 17 resultados previamente completos. No se repitieron búsqueda, dirección, corte ni inferencia. Las notas, manifiestos, snapshots y comparación visual permanecen en `evidence/eprem-recovery-aaaa-1791847935531-bb49f6e333ba48d488f24804c8222f10`, fuera del repositorio. La comparación de fotogramas no acredita reproducción humana del clip entero.
- Las 12 bloqueadas son escenas Stock `s00001`, `s00003`, `s00005`, `s00014`, `s00015`, `s00020`, `s00021`, `s00023`, `s00024`, `s00027`, `s00028` y `s00031`. Cada una consumió sus dos consultas y recibió hasta seis candidatos; la evaluación editorial los rechazó porque no mostraban con suficiente claridad la acción o relación esencial. Son falta de material pertinente entre los candidatos probados, no fallos de credenciales ni búsquedas vacías; su presupuesto actual está agotado.
- `s00025` permanece `failed` con `DURATION_MISMATCH`: el MP4 generado no coincidió con los fotogramas del plan. Hay una búsqueda, tres candidatos y una decisión `choose` aún en estado `evaluating`, sin selección final persistida ni MP4 final. La segunda consulta planificada no se usó.
- Según el código de continuación ya revisado, “Continuar pendientes” omitiría las 18 completas y las 12 bloqueadas con presupuesto agotado; podría procesar 10 Original y 23 Stock pendientes y reintentar S25 (34 escenas elegibles; hasta 47 consultas distintas restantes). Esa acción no se ejecutó en este respaldo.

### Diferencia entre el archivo guardado y la captura de interfaz

Las capturas recientes mostraban `19/64`, `Stock obtenido: 0.0 s`, además del aviso de que 133,5/57,2 s no permite asignar clips enteros de 2–3 s y ofrecían el reparto cercano 133,7/57,0 s. La lectura actual del `build/plan.json` indicado arriba muestra 18 completas y 26,8 s Stock obtenido; por tanto, el aviso de reparto sí coincide con los metadatos persistidos, pero el contador y el tiempo obtenido de la captura no coinciden con ese archivo. No se ha demostrado si la ventana tenía estado en memoria, una copia distinta o un refresco pendiente. No se cambia ni se vuelve a guardar el proyecto para resolver esta diferencia; queda pendiente de inspección de solo lectura en la instancia correcta.

### Guardado, compilación y tipos de evidencia

- **Incidente de guardado observado:** el registro del intento de S04 conserva `EPERM` al renombrar el temporal sobre `build/plan.json`. Se preservaron el plan previo, `.bak`, `.before-1b`, el temporal y sus snapshots; S04 se recuperó después mediante incorporación validada. No está demostrado si el bloqueo vino de una escritura concurrente, antivirus, sincronización o un handle del sistema. La corrección local añade reintentos acotados para `EPERM`/`EBUSY` y conserva el `.tmp` completo si el reemplazo vuelve a fallar; el estado anterior y las copias de respaldo se mantienen.
- **Cobertura automatizada:** las pruebas existentes registradas en el addendum de comparación (contrato 8/8, SIWC 11/11, selección 4/4, recuperación 25/25 y TypeScript) son pruebas locales; usan fixtures/stubs donde corresponde y no prueban calidad editorial general. La nueva prueba aislada `tests/build-storage.cjs` simula un `EPERM` transitorio y persistente, comprobando reintento, respaldo y retención del temporal. Esta simulación no prueba un bloqueo real de Windows/OneDrive.
- **Compilación/build:** la build aislada de recuperación terminó con código 0 para renderer, main y preload; verificó las rutas compiladas de reintento y no modificó `dist/index.html`. El hash del archivo protegido del worktree al preparar este respaldo es `D48253D1C57699AD76D8AC5E703126E1264B9BAB42820139198912106944D5BC`. En un intento de apertura se mostró una ventana de error sin captura ni texto recuperable; después Cipher alcanzó la pantalla inicial normal y el usuario cerró esa instancia. No se reprodujo el aviso mediante logs disponibles ni se hizo una escritura del plan desde la UI. El aviso de mezcla inviable de las capturas es un límite de reparto, no evidencia de fallo de compilación.
- **Comprobaciones reales previas:** S04 fue inspeccionada por hashes, metadatos de duración/formato y decodificación FFmpeg, con comparación visual de tres instantes. La posterior apertura de Cipher llegó a la pantalla inicial. No se comprobó en esa ventana el guardado bajo bloqueo real, la continuación, la reproducción completa de S04 ni exportación. No se hicieron nuevas llamadas externas, búsquedas, inferencias ni construcciones de medios para este respaldo.

### Cierre y siguiente orden de trabajo

1. Revisar y aprovechar el bot existente de Vibes.
2. Después integrar gráficos/visuales.

En una futura alternativa flexible a Stock, las escenas sin material pertinente deben distinguirse de errores técnicos de proveedor/descarga/evaluación. Cualquier redistribución entre Original, Stock, vídeo IA y Visuales deberá ser explícita y respetar el formato fijado, clips de 2–3 s, mezcla por tiempo y presupuesto. Esto queda como dirección futura; aquí no se implementa.

**Estado:** avance parcial guardable. No se acepta editorialmente el Stock general, no se da por terminado 1D-B y permanecen pendientes la inspección de la discrepancia UI/plan, la reproducción y exportación real y la reproducción del fallo de guardado en una condición de bloqueo identificada.
