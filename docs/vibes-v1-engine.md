# Cipher V1 — motor local de Vibes y perfiles versionados

**Estado:** entrega local revisable; no commit ni push. No hubo inicio de sesión, consultas remotas, prompts enviados ni generación de medios.

## Base de trabajo

- Repositorio: `seon4200/cipher-studio`.
- Worktree: `C:\graphify\_worktrees\cipher-v1-vibes-engine-20261012`.
- Rama: `codex/vibes-v1-engine-20261012`.
- Base verificada: `65c1466a38315a8180a3aedb1cb91eaebb72f538` (checkpoint publicado de un avance parcial de 1D-B; no representa aceptación completa ni cierre de 1D-B).
- La 1D-B es un worktree distinto. No se modificaron `aaa`, `aaaaa`, sus medios, perfiles ni planes. El `dist/index.html` protegido de los worktrees anteriores no se copió ni editó.
- El informe 1D-B leído confirma que sigue siendo un avance parcial: 18 resultados completos, 12 escenas Stock bloqueadas por pertinencia editorial, S25 fallida por `DURATION_MISMATCH` y 33 escenas pendientes en el archivo inspeccionado. Sus discrepancias de interfaz/plan, reproducción/exportación y guardado real permanecen pendientes; V1 no vuelve a procesarlas.

## Comparación y procedencia del motor

Se compararon las dos fuentes sin editarlas:

| Fuente | Estado comprobado | Uso en V1 |
|---|---|---|
| `C:\graphify\cipher-studio-unified-20261007`, `integration/cipher-animation-unified-20261007`, `655960a09aa4e863f3ce8a045b67d99882c6492d` | Árbol limpio | Base de `vibes_clips`: motor, CLI, validación, almacenamiento, autenticación local, adaptador de Cipher y pruebas. Conserva reconciliación de solicitudes inciertas, selección de imagen remota exacta y reintento de descarga de vídeo sin reenviarla. |
| `C:\graphify\cipher-studio-round-d`, `vibes-images-only-ui-v1`, `e73dc272e6d0a2c1fa62676f2daabebd92232cf1` | Árbol modificado y con archivos nuevos sin seguimiento; el HEAD no contiene todo el estado leído | Aportó el perfil fotográfico de imagen 2.0 y documentos de referencia, además de la prueba local del reintento de descarga de imagen. No se copió su interfaz ni su servicio que acoplaba planificación antigua. |

El overlay local de `round-d` añadía `images_only`, el reintento de descarga de la preview, un output root y parámetros explícitos de imagen. **Su CLI, sin embargo, rechaza `resume --animate-approved` para trabajos `images_only`**, por lo que su recorrido se detiene en la revisión y no puede continuar animando esa imagen dentro del mismo trabajo. La copia unificada admite la aprobación explícita en `execute_job`: carga el lote persistido, busca exactamente el `imageContentItemId` seleccionado y pasa ese objeto remoto a `manual_animate_image`; no sube ni genera otra imagen. También conserva el reintento de descarga de imagen. Se eligió esa ruta del motor unificado y se añadieron pruebas para el caso de CLI completo; los repositorios de origen quedan intactos y no se incorporaron la rama, la UI antigua, sus planes ni sus datos.

El módulo Python sigue siendo el CLI `vibes_clips` existente. Su núcleo real admite validación de plan, imágenes únicamente, generación y animación, seguimiento, recuperación/reconciliación, descarga, validación de archivos y serialización al shape de medios de Cipher. `VibesAI-api==1.5.0` permanece fijado en `requirements-vibes.txt`; V1 no cambió manifiestos ni versiones de dependencias. En esta verificación, Node instaló las dependencias declaradas por el lockfile, y el paquete Python se comprobó en el entorno Vibes preexistente, sin instalarlo en el Python global ni en el worktree.

## Perfiles conservados

- Imagen activa: `vibes-editorial-photographic-paper@2.0.0`, trasladado del archivo TypeScript local no rastreado de `round-d` y contrastado con `docs/vibes/ESTILO_APROBADO.md`. Se conserva la guía editorial: collage adulto, protagonista fotográfico reconocible, papel y bordes táctiles, grano discreto, sombras cortas, acentos justificados, variación compositiva y restricciones sobre personas, texto, decoración y estética 3D. El objeto TypeScript ya contiene solo dirección de imagen.
- Imagen histórica: `vibes-editorial-object-collage@1.0.0`, conservada en `docs/vibes/historico/ESTILO_APROBADO_v1.0.0.md` para trazabilidad; no sustituye el perfil actual.
- Movimiento separado: `vibes-object-collage-motion@1.0.0`. El ID identifica la extracción versionada hecha para Cipher V1; el documento original no definía un perfil de movimiento autónomo. La regla y plantilla se copiaron literalmente de la sección «Movimiento» de la fuente 1.0.0: imagen/protagonista/fondo quietos, cámara fija y uno o dos apoyos gráficos que entran y se detienen; sin zoom, paneo ni transformaciones.
- `vibes_clips/profiles.json` registra identificadores, tipo, estado y procedencia. El validador Python carga este catálogo local y admite planes históricos sin el contrato nuevo; los planes V1 deben declarar ambos perfiles, el ID y revisión de su plan Cipher y un formato de salida explícito. El manifiesto de trabajo conserva ese vínculo y el formato al reabrirse.
- **Comprobación ampliada de referencias (solo lectura):** el árbol de código no contiene los archivos de referencia, pero sí se localizó el proyecto privado `C:\graphify\cipher-studio-round-d\cipher-studio\proyectos\muestra-vibes-huygens-60s-20261006`. `materiales\ia\vibes\visual-references.json` y `style-profile.json` registran el set `vibes-editorial-photographic-paper-reference-set-20261006`, con ocho referencias clasificadas como `referencia de estilo`; las ocho rutas fuente existen allí: `01-aprobada.avif`, `02-aprobada.avif`, `03-aprobada.avif`, `04-aprobada.avif`, `05-aprobada.jpeg`, `06-aprobada.jpeg`, `07-aprobada.jpg` y `08-aprobada.jpg`, bajo `materiales\ia\vibes\referencias\`. Las cuatro primeras también tienen JPEG de vista previa en `referencias\vista-previa\`. No se copiaron imágenes al worktree ni se evaluó su licencia para distribución; siguen siendo recursos privados del proyecto.
- Ese mismo proyecto separa esas ocho referencias de estilo de sus **20 imágenes generadas**: `sequence.json` registra 20 assets y `materiales\ia\vibes\images\` contiene los PNG numerados 01–20. Los archivos de los trabajos conservan copias de resultados (20 en `jobs\2af6864e-751e-432e-b1bf-5b79f492e9aa\images\` y 7 en `jobs\35e78a33-57fc-43e1-80e7-0a2d6167d3d9\images\`). La comprobación fue por rutas, manifiestos y tamaños, sin abrir las imágenes.
- El perfil de imagen original contiene una nota de composición vertical 9:16. La serialización V1 fija `aspectRatio` de cada escena al formato ya elegido por Cipher (9:16, 16:9 o 1:1) y la validación rechaza discrepancias. La nota estilística no altera ni cambia el formato de proyecto.
- `src/main/config/styleGuide.json` ya existía en el worktree nuevo y se dejó intacto. Es el ajuste general de Visuales de Cipher, no el registro canónico de los dos perfiles Vibes.

## Límite Cipher → proceso principal → Python

`src/shared/vibes-contract.ts` define el documento serializable desde escenas y prompts ya aceptados en el plan Cipher: IDs, revisión, texto/intención, formato fijado, duración asignada y las versiones separadas de imagen y movimiento. Es una serialización pura; no llama al director ni crea otro planificador.

`src/shared/vibes-prompts.ts` compone prompts por escena a partir del fragmento narrado, contexto cercano, propuesta visual estructurada, elementos esenciales/opcionales y el formato fijado. Conserva por separado las reglas de imagen y movimiento; exige una acción explícita para el apoyo animado y no inventa esa acción. Solo serializa campos permitidos y descarta campos añadidos como rutas o datos de sesión. La función es local y pura; no envía prompts.

`src/main/vibes/contracts.ts` define operaciones y estados que el proceso principal podrá coordinar, argumentos `python -m vibes_clips ...`, directorio de trabajo y entorno Windows filtrado. La ejecución deberá usar `spawn(..., {shell:false})`. No pasa claves, cookie, sesión, cuenta SIWC ni secretos por argumentos, plan o entorno. `animate-approved` exige aprobación explícita y compara el ID remoto esperado con el ID de imagen persistido antes de construir los argumentos.

Python conserva su manifiesto y los identificadores remotos de Vibes; sus estados incluyen cola, generación de imagen/vídeo, imagen lista, descarga, terminado, fallo y reconciliación pendiente. El adaptador existente convierte resultados listos al contrato de medios Cipher. V1 **no conecta** este contrato a IPC, `BuildInput`, biblioteca, porcentaje IA, timeline ni botón Construir. Cipher seguirá siendo dueño de proyecto, plan, escenas, formato, duraciones y mezcla.

### Límite conocido de `images_only`

`images_only` termina con imágenes descargadas y estado `awaiting_visual_review`; no anima. Para animar después, la ruta disponible es `resume --animate-approved <sceneId>`. Comprueba y usa el `imageContentItemId` remoto seleccionado; no vuelve a generar ni a subir la imagen. V1 prepara este límite y sus pruebas, pero no añade controles de aprobación en Cipher. Faltan conexión IPC, seguimiento/UI de trabajo y la futura operación dedicada de animar un ID remoto existente desde la biblioteca.

### Autenticación, dependencia e intérprete

El código existente de Python puede leer una sesión local desde Windows Credential Manager (`CipherStudio.VibesClips.meta_session`) y, si falta/caduca, pedirla en un diálogo local oculto. Es una cookie de sesión privada, no una API key oficial; V1 no accedió, copió ni imprimió su valor, no añadió login Google y no cambió el almacén.

El paquete del motor continúa fijado por `requirements-vibes.txt` en `VibesAI-api==1.5.0`. Se localizó el entorno Vibes ya documentado en `%USERPROFILE%\vibes-bot-prueba\.venv\Scripts\python.exe`; la ruta expandida en esta máquina es `C:\Users\John Benites\vibes-bot-prueba\.venv\Scripts\python.exe`. Ese intérprete informa Python 3.11.9, metadatos de distribución `VibesAI-api==1.5.0` y módulo `vibes_api` instalado en su propio `site-packages`. La inspección consultó solo ejecutable y metadatos; no leyó el almacén de credenciales, no importó el módulo para conectar ni abrió sesión.

V1 no contiene todavía un ejecutor integrado de Cipher: `VibesInvocationRequest.pythonExecutable` es explícito, pero ningún `spawn` ni IPC lo resuelve o usa. **Para la conexión de V2**, Cipher deberá pasar a ese campo la ruta del entorno Vibes bajo `%USERPROFILE%` (o su equivalente resuelto en la instalación), comprobar su existencia y no caer silenciosamente en el Python global. Las pruebas Python de esta entrega también se ejecutan con ese intérprete.

## Verificación local

Resultados locales del 12 de octubre de 2026:

- `npm ci --ignore-scripts --no-audit --no-fund`: instaló 367 paquetes desde las versiones del lockfile; la huella SHA-256 de `package-lock.json` fue `A07BC5A895188BF9DB7F12AB635A8A19E18861E0A675134F26438FFC94A9512B` antes y después. Los scripts se desactivaron para evitar builds/hooks; no se ejecutó `npm run build` ni Vite.
- `node_modules/.bin/tsc.cmd --noEmit`: pasó después de eliminar campos duplicados de `VibesPlanSceneDraft` y `VibesPlanScene` y tipar como `unknown` los valores de las validaciones de arrays. No emitió archivos.
- `python -m vibes_clips --help` enumera `run`, `resume` y `validate-plan`; `validate-plan` aceptó sin conexión el fixture histórico de una escena y el fixture V1 con formato 16:9, procedencia y ambos perfiles. No ejecutó `run` ni `resume` fuera de la prueba con cliente simulado descrita arriba.
- `python -m unittest discover -s tests/vibes_clips -v`: 23/23 con el cliente remoto simulado. La prueba nueva `test_cli_images_only_then_approved_animation_reuses_exact_image_and_video_batch` recorre el `main()` real del CLI: crea y persiste un trabajo `images_only`, conserva el ID remoto de la imagen aprobada, anima ese mismo objeto, simula una descarga de vídeo inválida, reanuda mediante `--retry-scene` consultando el lote de vídeo ya guardado, valida el archivo simulado y verifica que un `resume` posterior no autentica ni vuelve a enviar. Contadores finales: 1 generación de imagen, 1 descarga de preview, 1 solicitud de animación, 2 intentos locales de descarga de vídeo por el fallo simulado; mismos IDs de imagen y lote de vídeo. Todo ocurre en un directorio temporal que se elimina al terminar.
- `node --test tests/vibes-contract.cjs`: 7/7 usando `typescript.transpileModule` de la versión instalada desde el lockfile. El primer intento tras instalarlo encontró una incompatibilidad del cargador de prueba: el resultado CommonJS del compilador se reescribía como si fuera el fallback de Node y perdía sus exports. Se corrigió el cargador para separar ambas rutas (CommonJS emitido por TypeScript o fallback de Node 24) y la suite pasó completa.
- El test de CLI simula un fallo de medios para verificar el reintento de descarga. No prueba la red de Vibes, la vigencia de la sesión, la disponibilidad del servicio ni su validación real de vídeo.
- No se hizo login, llamada a Vibes, envío de prompts, consulta de trabajos remotos ni generación real; no hubo consumo de créditos. La instalación npm se limitó a las dependencias declaradas en el lockfile y fue solicitada para poder ejecutar TypeScript.

Hashes SHA-256 de referencia: motor unificado original `BBD62E292EAAE1E7DC8D67CEF46F0E08D8A22EBFD3A28DFE085399AE83F11D15`; CLI unificado (igual al copiado) `0B933909B1C06A18E69B82F90AB46F716834E06A49FFB7E8D69735BA1FA87478`; almacenamiento `0AA26053EE73015062FAA57379C9BB687AD4080BC3A60F628B10927363701F37`; autenticación local `813DB7FCD88DA65546A9920C3CC3CAFA7AA98A1375A331C1E1AA82FBA6D4920A`; adaptador Cipher `26E0F6B9DDE1A7BDED683C73CEA7186DF53BE82758BBE1A8DF475532297A4A45`. Perfil TypeScript de imagen de `round-d` antes de separar movimiento: `E12868FE284715E0A717453492D4935184CD4CC3222650C010D8B094890FD7F9`; el documento histórico de movimiento trasladado conserva el mismo hash fuente y destino `996CB96A915CA197EBC525ECF04FEE4520013293AFB121EEF1B2A905AC992001`. Ambos manifiestos de origen contienen la misma dependencia fijada `VibesAI-api==1.5.0`; se tomó el de la copia unificada.

## Siguiente secuencia acordada

1. **V2 — conexión y preparación de una prueba individual:** integrar en el proceso principal el ejecutable Python explícito del entorno Vibes existente, invocar el CLI sin shell, relacionar el trabajo con el plan/revisión elegidos, seguir/reconciliar estados y preparar la aprobación/animación de una escena con cliente simulado primero. Después podrá autorizarse una única prueba real si el usuario la solicita. V1 no dejó IPC ni `spawn` conectado.
2. **Fase posterior — integración del proveedor de medios en Cipher:** conectar resultados IA a porcentajes, biblioteca y Construir, conservando las escenas Original/Stock, el audio y la recuperación.
3. **Después — Visuales/Gráficos:** Canvas se incorporará como motor de Visuales en la fase acordada. V1 no incluye Canvas, no modifica mezclas ni timeline y no genera medios.

## Estado posterior: V2

La conexión local del ejecutor, la UI mínima, el preflight de imagen guardada y sus pruebas simuladas se documentan en [docs/vibes-v2-conexion.md](./vibes-v2-conexion.md). V1 sigue siendo el traslado local del motor y sus perfiles; V2 no ha iniciado sesión ni generación remota. La verificación real de sesión queda como paso manual explícito.
