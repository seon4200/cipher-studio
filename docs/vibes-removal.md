# Retirada de Vibes de Cipher Studio

## Estado

Retirada selectiva preparada en la rama `codex/remove-vibes-cipher-20261013`, basada en `65c1466a38315a8180a3aedb1cb91eaebb72f538`. El alcance es desconectar el bot de Vibes de la app y conservar el comportamiento ajeno.

## Cambios

- Se eliminan el proveedor Playwright de Vibes, su ejecutor Python, los handlers IPC, paneles, pruebas y manifiesto Python. Los módulos Vibes que eran archivos locales sin seguimiento también se retiraron del worktree; el respaldo selectivo externo al repositorio conserva el código y la documentación previos.
- Se quita Playwright de `package.json` y `package-lock.json`: el único uso activo estaba en el bot retirado. Las menciones que quedan están en notas y diffs históricos. No se eliminan instalaciones globales.
- Los proyectos antiguos mantienen sus campos de procedencia y resultados IA. El código no los completa ni modifica. Una escena IA terminada conserva su medio; una escena IA pendiente queda bloqueada con `AI_MEDIA_UNAVAILABLE`, sin sustituirse por Original o Stock.
- Los planes nuevos con porcentaje IA se rechazan antes de guardarse. El recorrido normal de Original y Stock permanece en `BuildRunner`.
- MiniMax continúa en su flujo manual separado (`generate-minimax-video` y la ruta de montaje que llama a fal.ai). `@fal-ai/client` se conserva porque esas rutas lo utilizan. Los adaptadores DeepSeek/SIWC y el recorrido Stock no se modificaron.
- Se conservan las modificaciones ajenas ya presentes en el worktree, incluida la captura de contexto de escenas para el director. No forman parte del cambio publicado.

## Verificación

- TypeScript: `npx tsc --noEmit` correcto.
- Recuperación y construcción: 26/26 pruebas correctas. Incluye rechazo de nuevas escenas IA, conservación de un clip IA terminado y bloqueo explícito de escenas IA pendientes. La suite se repitió después de corregir la ruta de salida del fixture.
- Contrato del director: 8/8.
- SIWC: 11/11.
- Selección Stock: 4/4.
- Ubicación de proyectos: 2/2.
- Build de Vite: renderer, proceso principal y preload compilados a una carpeta temporal. El hash de `dist/index.html` protegido se mantuvo `1D7A675E01AA3B60A22034BE181AD10C28133D6CEE7D0C19133FE09BFB79D860`.
- La barrera solo se aplica a planes nuevos o solo planificados que asignan tiempo a la categoría IA de `BuildRunner`. MiniMax usa IPC y generación propios, no el ejecutor del plan; su código permaneció sin cambios. Las rutas de Original/Stock pasan sus suites. No se hizo generación real de MiniMax ni prueba manual de interfaz en esta retirada.

## Límites y pendientes

- Se comprobó compilación y lógica automatizada; no se validó visualmente una ventana nueva.
- No se repitieron llamadas externas ni se construyeron medios.
- Los problemas editoriales históricos de Stock permanecen documentados y fuera del alcance.
- Los documentos históricos y la configuración Vibes local que no son necesarios para la app permanecen solo en el worktree o en el respaldo; no se publican.
