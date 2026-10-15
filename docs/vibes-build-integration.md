# Vibes en «Construir montaje» — integración local

**Estado:** implementación local comprobable; la aceptación real de medios sigue pendiente.  
**Fecha:** 2026-10-13  
**Worktree:** `C:\graphify\_worktrees\cipher-v1-vibes-engine-20261012`  
**Rama:** `codex/vibes-v1-engine-20261012`  
**Base/HEAD:** `65c1466a38315a8180a3aedb1cb91eaebb72f538` (confirmado por `git rev-parse HEAD`; el trabajo V1/V2 y esta integración permanecen locales, sin commit ni push).


Se conservaron los cambios locales V1/V2. El `dist/index.html` protegido no se reemplazó; su SHA-256 antes y después de la compilación aislada fue `1D7A675E01AA3B60A22034BE181AD10C28133D6CEE7D0C19133FE09BFB79D860`.

## Recorrido integrado

1. **Nueva versión y reparto.** El botón de construcción normal llama a `handleBuildIATimeline` en `src/renderer/src/main.tsx` y a `generate-timeline-assets` en `src/main/index.ts`. El planificador existente reparte fotogramas entre Original, Stock e IA; cada escena ocupa 2–3 segundos inclusive y conserva el formato fijado. Antes de reemplazar el plan activo, la ejecución `new` archiva el anterior en `build/history/<plan-id>.json`; resultados nuevos usan una carpeta y una versión de timeline distintas. Gráficos sigue siendo una superposición y no recibe porcentaje de tiempo.
2. **Dirección.** `BuildRunner` usa el director elegido en el proyecto. Recibe el guion completo, las escenas IA delimitadas con ID/categoría/duración/formato y el contexto de hasta dos segmentos vecinos. Cada intento guarda plan/revisión, IDs de escena, proveedor/modelo solicitado, fechas, resultado y los IDs/modelo que devuelve el servicio. Para IA, un intento incierto no se reenvía automáticamente al continuar.
3. **Imagen.** `createVibesBuildProvider` genera un trabajo `images_only` con ID estable y una imagen para cada escena IA. El prompt usa el guion completo, el contexto vecino, la propuesta del director, el formato fijado y el perfil `vibes-editorial-photographic-paper@2.0.0`. La implementación solo envía la descripción textual del perfil y registra `referenceMode: profile-text-only`; no envía los píxeles de las referencias privadas ni afirma que el modelo las haya visto.
4. **Evaluación y movimiento.** El mismo proveedor/modelo ChatGPT seleccionado revisa la imagen real recibida y debe elegir su ID, el formato y el ajuste. Si la rechaza o la deja pendiente, la escena se bloquea antes de animar. Si la acepta, devuelve uno o dos apoyos gráficos compatibles con la composición; Cipher compone el prompt de movimiento con el perfil separado `vibes-object-collage-motion@1.0.0`. El protagonista, fondo y cámara permanecen fijos; el apoyo entra o aparece y se detiene. La animación usa el ID remoto de esa imagen exacta; no la vuelve a cargar ni genera otra imagen.
5. **Seguimiento, revisión y recorte.** El motor sigue o reconcilia el mismo trabajo guardado, conserva IDs y lotes, descarga y valida el vídeo completo. El evaluador recibe muestras etiquetadas de tres intervalos y los encuadres candidatos, con muestras en dos tiempos por combinación. Solo una decisión `choose` con IDs suministrados por Cipher permite continuar. Luego FFmpeg recorta el intervalo elegido a los fotogramas/duración de la escena y al formato fijado, sin audio generado; el audio principal permanece en la pista existente.
6. **Biblioteca y timeline.** El corte validado del plan permanece en `materiales/builds/<plan-id>/<scene-id>.mp4`. Además se publica una copia de biblioteca con nombre estable `materiales/ia/Vibes-<plan-id>-<scene-id>.mp4` y su ruta relativa se guarda en la procedencia de Vibes. La publicación verifica el hash, es idempotente y no sustituye un archivo distinto. En una construcción completa, el handler existente coloca los clips del plan en una nueva versión de timeline y conserva la pista de audio; si el build queda parcial, los clips IA ya completos se refrescan en la biblioteca, pero no se arma una timeline incompleta.

El soporte IA queda habilitado para el flujo normal. El porcentaje IA requiere motor local disponible, director ChatGPT seleccionado, catálogo/modelo válido y una sesión Vibes verificada explícitamente. DeepSeek sigue disponible como director, pero Cipher se detiene con un error claro si se le pide evaluación visual Vibes que no puede ofrecer; no cambia de proveedor. La prueba individual y la inspección de decisiones continúan disponibles para revisión y diagnóstico, no son pasos obligatorios del flujo normal.

## Visuales y Gráficos

En esta fase `SourceKind` solo admite `original`, `stock` e `ia`. La interfaz dice que Visuales/Canvas está pendiente y no permite asignarle tiempo; no hay sustitución automática de Stock por IA. Gráficos sigue siendo una pista superpuesta, fuera del reparto de escenas.

Contrato que deberá incorporarse al mismo recorrido cuando exista Canvas:

- **Entrada:** proyecto, ID/revisión del plan y escena; guion completo y contexto vecino; propuesta visual; duración/fotogramas; formato y dimensiones fijados; límites y cancelación.
- **Salida:** trabajo persistido con ID remoto/proveedor, estado conciliable, solicitudes y tiempos; archivo de vídeo de escena con ruta confinada al proyecto, hash, duración, dimensiones, decodificación y presencia de audio declaradas. Cipher valida todo antes de insertar el clip.
- **Recuperación:** reabrir/continuar consulta el mismo trabajo y sus IDs; los resultados completos no se regeneran. Visuales contará como duración de escena completa. Gráficos permanecerá como overlay. La futura redistribución flexible tendrá que mostrar el reparto real y distinguir material inadecuado de error técnico, sin reemplazar fuentes en silencio.

## Verificación local

Las pruebas se ejecutaron con datos temporales y dobles de cliente; **no enviaron solicitudes remotas ni generaron medios**.

- `npx tsc --noEmit`: correcto.
- `node --test tests/vibes-build-provider.cjs`: 4/4; incluye mezcla 12,887 s, límite 2–3 s, una imagen/una animación simuladas, revisión, recorte, recuperación tras corte, publicación idempotente y colisión sin sobrescritura.
- `node --test tests/build-recovery.cjs`: 25/25 en la suite actual. El `21/21` anotado inicialmente en este informe estaba desactualizado; el informe de 1D-B ya registraba 25/25. La corrida actual confirmó 25 pruebas aprobadas, sin fallos.
- `node --test tests/director-contract.cjs`: 8/8.
- `node --test tests/director-siwc.cjs`: 11/11.
- `node --test tests/vibes-contract.cjs`: 19/19.
- `node --test tests/stock-selection.cjs`: 4/4.
- `python.exe -m unittest discover -s tests\vibes_clips -p test_core.py`, con `%USERPROFILE%\vibes-bot-prueba\.venv\Scripts\python.exe`: 26/26.
- `npx vite build` en `C:\Users\John Benites\AppData\Local\Temp\cipher-vibes-buildflow-20261013-023049-16fd13c2`: renderer (1606 módulos, `dist/index.html` SHA-256 `978BA957134426829188527326401F2D7689E67D05EC0F4222B56688FC878D61`), main (590,02 kB, SHA-256 `185625A31A908C6D3FBF581896E11FA4F08DFA50CC55AC9F1781AE900803DD3A`) y preload (6,43 kB) compilados. Se incluyeron el `package.json`, `vibes_clips` sin caché, perfiles fijados y enlaces a las dependencias y al runtime Electron 44.7.0 existentes. El preflight local respondió `engineAvailable=true`, Python 3.11.9, `VibesAI-api==1.5.0`, FFmpeg/FFprobe disponibles, perfiles válidos y credencial presente pero no verificada. No demuestra que la sesión remota esté activa.

## Ensayo real pendiente

Hay un original local `C:\Users\John Benites\OneDrive\Pictures\video 12\video 12.mov`, con duración comprobada de 12,887 s. Está asociado a un proyecto de prueba anterior; no se modificó. La prueba nueva debía usarlo en un proyecto separado, con una escena IA y el resto Original.

**Ejecución remota en este avance: cero.** No se hizo planificación SIWC, generación de imagen, animación, consulta/polling remoto ni descarga. El presupuesto previsto para un build normal con una escena IA es: como máximo una dirección, una evaluación de imagen, una evaluación de vídeo, una generación de imagen y una animación.

En la revisión del 2026-10-13 el proceso de la instancia anterior (`cipher-v2-full-flow-20261013-02`) ya no estaba activo. La build aislada actual está en `C:\Users\John Benites\AppData\Local\Temp\cipher-vibes-buildflow-20261013-023049-16fd13c2`; todas las fuentes de código relevantes tienen fecha anterior a `build.log`, por lo que coincide con el código local actual. Solo cambió este informe después de compilar. El renderer, main y preload se compilaron en esa carpeta; no se modificó el `dist/index.html` protegido del worktree.

La revisión anterior de UI falló al activar la ventana con el error exacto `failed to activate captured window`; al actualizar la selección volvió a fallar y se detuvo el control. Esto no demuestra un error de la build. Ahora, con la instancia anterior cerrada, se abrirá una única instancia de la build aislada usando el perfil compartido. Aún no se creó el proyecto de prueba ni se validaron sesión visible, vídeo, biblioteca, timeline, recuperación al reabrir o exportación.

```powershell
$build = 'C:\Users\John Benites\AppData\Local\Temp\cipher-vibes-buildflow-20261013-023049-16fd13c2'
$env:NODE_PATH = Join-Path $build 'node_modules'
& (Join-Path $build 'electron-runtime\electron.exe') '--user-data-dir=C:\Users\John Benites\AppData\Local\Temp\cipher-v2-userdata-20261012' $build
```

La edición del informe no altera la build. La aceptación editorial de imagen/vídeo y la comprobación visible de biblioteca/timeline siguen pendientes.

## Addendum de preparación del ensayo — 2026-10-13

- **Discrepancias aclaradas:** el commit base verificado es `65c1466a38315a8180a3aedb1cb91eaebb72f538`; `65e6afb` era un error tipográfico. La cifra `21/21` también estaba desactualizada: `node --test tests/build-recovery.cjs` ejecutó 25 pruebas actuales y las 25 aprobaron; el informe previo de 1D-B coincide en 25/25.
- **Ensayo previo recuperado:** en el perfil de prueba ya existía `Vibes-E2E-20261013`, ID `vibes-e2e-20261013-1791868714094`, con el plan `5babbad0-21a7-413e-8178-375790d6dcee`, revisión 1, creado el 2026-10-13 05:30:42. El plan está `ready`, 387 fotogramas a 30 fps (12,9 s), con 151 fotogramas Stock y 236 Original; contiene dos escenas Stock y tres Original, sin escenas IA. Tiene un intento de dirección registrado. Los archivos son el plan y sus respaldos, el estado del proyecto y `materiales/audio/maestro.m4a`; no hay trabajo ni salida Vibes que reanudar. No se modificó ese proyecto.
- **Compatibilidad con el objetivo actual:** ese plan no satisface IA 20 % / Original 80 % / Stock 0 %. No se lo presentará como prueba de Vibes ni se le cambiarán categorías en sitio. Un plan nuevo compatible requiere otra planificación. El usuario autorizó ampliar el máximo a cuatro solicitudes totales: el intento de dirección ya guardado más una dirección nueva, revisión de imagen y revisión de vídeo. Aún no se envió ninguna solicitud nueva.
- **Build abierta:** renderer, main y preload de `C:\Users\John Benites\AppData\Local\Temp\cipher-vibes-buildflow-20261013-023049-16fd13c2` se compilaron antes de esta actualización documental y siguen correspondiendo al código local. La ventana cargó `file:///C:/Users/John%20Benites/AppData/Local/Temp/cipher-vibes-buildflow-20261013-023049-16fd13c2/dist/index.html`, está en la pantalla inicial y muestra los proyectos recientes del perfil. PID principal 5924, perfil explícito `C:\Users\John Benites\AppData\Local\Temp\cipher-v2-userdata-20261012`; `projects-location.json` y el estado local existen. Solo hay una ventana de Cipher. `electron-runtime` es un junction hacia un runtime compartido; el proceso recibió como directorio de app la build temporal nueva. La UI no se abrió sobre ningún proyecto y no inició solicitudes, búsquedas ni generaciones.
- **Integridad:** el `dist/index.html` del worktree conserva SHA-256 `1D7A675E01AA3B60A22034BE181AD10C28133D6CEE7D0C19133FE09BFB79D860`. Los registros de arranque están junto a la build temporal (`cipher-launch-20261013.log`, `cipher-stdout-20261013.log`, `cipher-stderr-20261013.log`); contienen avisos estándar de Electron y rutas locales, no se ha volcado ninguna credencial.
