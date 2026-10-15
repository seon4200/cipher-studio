# Motor local de Vibes para Cipher

`vibes_clips` ejecuta planes JSON ya preparados por Cipher; este motor no planifica escenas ni selecciona el proveedor Director. El CLI Python envía cada `imagePrompt` y `motionPrompt` del plan tal como están escritos; no concatena automáticamente una guía ni llama a DeepSeek. V1 registra la imagen `vibes-editorial-photographic-paper@2.0.0` y el movimiento `vibes-object-collage-motion@1.0.0` por separado. El motor existente todavía no construye prompts a partir del Director ni está conectado al botón Construir.

La guía de imagen está en [ESTILO_APROBADO.md](ESTILO_APROBADO.md). El texto de movimiento procede literalmente del histórico [ESTILO_APROBADO_v1.0.0.md](historico/ESTILO_APROBADO_v1.0.0.md); el ID independiente identifica la extracción hecha para Cipher V1. Los prompts de escena deben conservar esas dos versiones, usar el formato elegido por Cipher y mantener el contexto y la intención del plan.

## Preparar y ejecutar imágenes para revisión

En PowerShell, con el entorno donde está instalado `VibesAI-api==1.5.0`:

```powershell
$py = "$env:USERPROFILE\vibes-bot-prueba\.venv\Scripts\python.exe"
$plan = "plans\vibes\mi-plan.json"
& $py -m vibes_clips validate-plan $plan
& $py -m vibes_clips run $plan --images-only --concurrency 1
```

Usa un plan ya revisado, con IDs de escena procedentes del plan Cipher. `--images-only` descarga los PNG, conserva los identificadores remotos y deja el trabajo en `awaiting_visual_review`. Esta orden no solicita animaciones. El contrato V1 también vincula el plan del proveedor al ID/revisión de Cipher y al formato elegido; el motor no puede cambiar la orientación del proyecto.

La sesión se lee desde Windows Credential Manager. Si falta o caducó, se solicita localmente mediante el diálogo de entrada oculta; no debe incluirse en código, argumentos, manifiestos ni registros.

## Reanudar y aprobar más adelante

Para reanudar el mismo trabajo por `jobId`:

```powershell
& $py -m vibes_clips resume <jobId>
```

La reanudación omite escenas terminadas y reconcilia solicitudes remotas inciertas antes de volver a generarlas. Las imágenes técnicamente válidas siguen pendientes de revisión estética. Después de que el usuario apruebe una composición, se puede animar con `--animate-approved <sceneId>`.

## Configuración efectiva y trazabilidad

El ejecutor recibe exactamente `imagePrompt` y envía una variación, la relación de aspecto de la escena y la configuración explícita `480p`, `midjen-base`, `gemini-2.5-flash`, `generationType=t2i` y `directGeneration=true`. No envía ingredientes, referencias de estilo ni moodboard. El modelo de prompt es la opción nativa del SDK de Vibes para mejora/análisis; no se agrega un segundo servicio local de IA ni una receta de estilo al texto del prompt. No se puede garantizar una interpretación idéntica en el servidor.

Los resultados se guardan en `Descargas/VibesClips/<jobId>/`, con `plan.json`, `manifest.json`, `progress.jsonl` e imágenes bajo `images/`. El manifiesto conserva el estilo aplicado por escena, incluidos trabajos que se reanudan con prompts de distintas versiones. Los documentos, planes y trabajos anteriores se conservan para trazabilidad.

`stylePromptBuilder.ts` y `styleGuide.json` no tienen llamadas activas desde otros módulos en este checkout. Se conserva su función, actualizando el estilo predeterminado y su respaldo para que reflejen el documento aprobado. El motor gráfico Visuales no forma parte del ejecutor Vibes.
