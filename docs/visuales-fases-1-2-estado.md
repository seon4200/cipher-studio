## Revision vigente solicitada por el usuario

Ver docs/revision-recuperacion-visuales-20261015.md. La entrega sigue incompleta: se recomienda recuperar selectivamente la interfaz anterior, conservando conexiones, cifrado y componentes probados. Se comprobo que la instancia abierta usa el build anterior a TypeSafe y que falta el productor de selecciones/render para el montaje. Se creo respaldo verificado; no se aplico reset ni cambio de rama.

## Comprobación real de la clave y de Jev

La clave ingresada por el usuario se leyó desde el almacén cifrado. GET /v1/models y cinco solicitudes reales POST /v1/systemone terminaron correctamente. No se imprimió ni se copió la credencial.

Modelo solicitado: jev-latest. Modelo devuelto: jev-1.13.0. Se reutilizaron los requisitos y candidatos del intento real ChatGPT resp_05ecb10f67373813016ad195f3eaa487d29579f3d34e0b22cf.

Resultado: 1 recurso elegido y validado por ID/archivo/hash (escena 2, editorial-hero-h025-v1; confianza 0.56). En las otras cuatro escenas Jev respondió ninguno adecuado. Se conservaron las probabilidades y los IDs locales; el proveedor no entregó x-request-id.

Evidencia: docs/evidence/visuales-20261015/jev-real-result.json. Esta comprobación ejecutó el adaptador real dentro de Electron; no fue una interacción de UI ni una nueva ejecución del montaje.

El bloqueo de credenciales queda resuelto. No se declara montaje completo: sigue pendiente el tramo selección → configuración/render → timeline y la cobertura de las escenas sin candidato adecuado. El proyecto existente sigue con su plan anterior pendiente; no se sustituyó por un video simulado. Fases 2 y 3 no se cierran con esta prueba aislada.

---
## Correccion verificada del ingreso de clave

El fallo comunicado por el usuario se reprodujo: stdin llegaba vacio a Electron. Se sustituyo por un canal local de Windows restringido al usuario actual. La autoprueba completa paso sin tocar el almacen real. Evidencia: docs/evidence/visuales-20261015/secure-cli-fix.md. El comando de ingreso sigue siendo powershell -NoProfile -File .\scripts\set-jev-key.ps1.

## Actualización: Jev identificado como TypeSafe

El usuario identificó el servicio mediante https://console.typesafe.ai/keys. Se revisó la especificación oficial https://api.typesafe.ai/openapi.json y https://api.typesafe.ai/redoc. Esta actualización sustituye el bloqueo anterior de proveedor sin identificar.

- API: https://api.typesafe.ai ; GET /v1/models y POST /v1/systemone. Autenticación Bearer. Pregunta choice con criterios definidos por Cipher y opción explícita de ninguno adecuado.
- Nuevo adaptador: src/main/visuals/jev.ts. Consulta modelos, valida decisión/ID/confianza/probabilidades/uso, vuelve a comprobar el hash del archivo y conserva ID local de solicitud separado del ID del proveedor. No registra claves ni cuerpos de errores.
- Conectado al orquestador y al almacén seguro desde src/main/index.ts. Las decisiones se asociarán a cada escena en el registro del intento; la preparación y render automático posterior todavía están pendientes.
- Readiness y el panel ya identifican TypeSafe y distinguen clave guardada de conexión validada.
- Pruebas de contratos: tests/jev.cjs, 6/6 correctas; conjunto combinado 24/24 correcto. Son respuestas simuladas, no llamadas reales a TypeSafe.
- Compilación preparada en .tmp-visuals-audit/app-typesafe. La instancia ya abierta corresponde al build previo; falta abrir este build para la prueba autenticada.
- La credencial enviada al chat NO se usó, NO se copió a archivos ni comandos y NO se validó. Debe revocarse en la consola TypeSafe y reemplazarse mediante entrada oculta.
- Siguiente paso manual en el checkout actual: powershell -NoProfile -File .\scripts\set-jev-key.ps1. Ingresar solo la nueva clave en el prompt oculto. No compartirla en el chat.
- Fases 2 y 3 siguen pendientes. Sin llamada real Jev, sin video final nuevo.

---

# Cipher Visuales: estado vigente de fases 1–4

Actualizado: 15 de octubre de 2026, America/Bogota. Esta sección sustituye las conclusiones del registro histórico conservado al final.

## Estado y criterios de cierre

| Fase | Estado real |
|---|---|
| 1 | Validación parcial. 309 imágenes verificadas por hash, 40 referencias de plantillas verificadas y tres contratos con renders históricos correctos. No se revisaron visualmente las 40 plantillas ni se hicieron nuevos renders de todos sus presets. |
| 2 — selección local real | **Pendiente.** ChatGPT respondió realmente dos veces. Desde la aplicación dirigió cinco escenas y Cipher preparó candidatos locales. Falta identificar y conectar el proveedor/modelo/API de Jev; no hubo llamada real a Jev ni elección aceptada. |
| 3 — mezcla y montaje | **En progreso.** Cálculo por cuadros, controles, persistencia, IPC, consumo de medios locales, conexión al timeline y validación previa de exportación implementados. Probados el planificador y la UI con cobertura pendiente. El montaje completo, conservación real de audio, exportación y revisión del video siguen pendientes. |
| 4 | No iniciada. No se implementaron proveedores de búsqueda ni descarga externa. |

No hay un video final nuevo. La prueba de 15 segundos dejó **450 cuadros pendientes**, no 15 segundos completados. No se presenta el ensayo histórico simulado de 9 segundos como resultado nuevo.

## Checkout y conservación

- PC: DESKTOP-AC5AAK0.
- Checkout: `C:\graphify\_worktrees\cipher-visuales-20261014`.
- Rama: `checkpoint/cipher-visuales-start-20261015`.
- HEAD inspeccionado: `816ee68a4e8688bad38bcb53d631ccdaf36c136a`.
- Se leyeron CLAUDE.md, informes, código, configuración y pruebas. No se encontraron AGENTS.md en las rutas inspeccionadas.
- Al comenzar existían modificaciones de `project-state.json` y copias `.bak` / `.before-1b`. No se descartaron ni sobrescribieron deliberadamente. No hubo cambio de rama, reinstalación ni commit.
- La aplicación abierta se compiló desde este checkout en `.tmp-visuals-audit/app`; no es una instalación anterior.

## Cambios implementados

- `src/shared/local-mix.ts`: porcentajes explícitos y suma 100, cuotas globales/por escena en cuadros, Stock primero, exclusión absoluta de fuentes a 0 %, redistribución del faltante Stock según pesos y capacidad, consumo de metraje finito entre escenas, referencias y razones. La falta de cobertura permanece pendiente.
- `src/main/visuals/mix-project.ts`: lee escenas guardadas; valida medios locales mediante ffprobe, encuadre y hash cuando existe; genera plan persistente; recorta clips únicamente si hay cobertura completa; no monta parcialmente sobre el timeline existente. Los clips de salida se conectan al timeline conservando los objetos de audio. Incluye validación de referencias y tiempos antes de exportar.
- `LocalMixPanel.tsx`, `main.tsx`, main/preload: modo explícito “Usar mezcla de fuentes locales”, controles Original/Stock/Visuales sin reajustes silenciosos, guion local opcional de una escena de 3 segundos por línea, planificación real por IPC, persistencia y reapertura. El modo antiguo mantiene su configuración independiente.
- `local-catalog.ts` y `orchestrator.ts`: estructura por escena con ID, inicio, fin, duración, intención y requisitos; candidatos con IDs, descripción, etiquetas, tipo, disponibilidad y compatibilidad; validación posterior de ID/confianza/hash. El filtrado textual local es conservador y puede dejar cero candidatos. Las plantillas se ofrecen solo para el formato y contrato de 3 segundos comprobados; “contrato probado” no significa revisión individual de cada preset.
- `readiness.ts` y VisualsStudioPanel: la falta de búsqueda externa dejó de bloquear el recorrido local.
- `jev-key-store.ts`, `scripts/jev-key-cli.ts`, `scripts/set-jev-key.ps1`: almacenamiento con Electron safeStorage (protección de Windows), sin alternativa en texto plano; entrada oculta de terminal y transferencia por stdin, no por argumentos.

Limitación de integración pendiente: el montaje Visuales espera selecciones reales por escena y sus artefactos renderizados. Todavía falta el adaptador Jev y completar el tramo selección → configuración/render de plantilla → asociación automática de esos artefactos. El almacenamiento seguro no identifica un proveedor ni convierte una clave en una conexión funcional.

## Pruebas realizadas

- TypeScript y `npm run build`: correctos, incluido el build con los últimos mensajes de bloqueo.
- `node --test tests/local-mix.cjs tests/local-catalog.cjs tests/visuals-readiness.test.mjs tests/visuals-orchestrator.test.mjs`: **18/18** correctas. Incluyen suma menor/mayor que 100, fuentes excluidas, Stock suficiente/insuficiente, alternativa única, capacidades agotadas, pendientes, redondeo, metraje no reutilizado, persistencia JSON, IDs inválidos y archivos cambiados. Son pruebas de contratos/datos; no acreditan llamadas Jev reales ni montaje audiovisual completo.
- Caso obligatorio: 3000 cuadros, Stock 40 %, Original 0 %, Visuales 60 %, Stock disponible 900 → Stock usado 900, Visuales 2100, Original 0, pendiente 0.
- Cifrado real del sistema: un valor aleatorio de prueba se guardó cifrado en carpeta temporal, se recuperó correctamente y no estaba contenido como texto en el archivo. La carpeta se eliminó. El almacén de producción no tenía clave Jev. Se comprobó sintaxis PowerShell; no se solicitó ni introdujo una clave real.
- Se corrigió un fallo de resolución de imports de las pruebas Node y se ajustó una expectativa histórica que exigía búsqueda externa.
- Interfaz real Electron, sin mock: creación del proyecto, selección de ChatGPT/modelo, configuración 0/0/100, guion de cinco escenas, error al introducir suma 110 %, solicitud real, cálculo de pendientes, guardado y reapertura por botones normales. También se recargó el renderer recién compilado y se reabrió el ensayo.

## Conexiones reales

ChatGPT: cuenta existente autorizada; no se pidió API key ni reconexión.
- Auditoría inicial: `gpt-6.1-sol`, respuesta `resp_0a8f3042cb0b8bc7016ad185ac315087d1b9f80e256eb07390`.
- Proyecto desde UI: `gpt-6.1-sol`, respuesta `resp_05ecb10f67373813016ad195f3eaa487d29579f3d34e0b22cf`, 32934 ms, cinco escenas de 90 cuadros.
- Listas locales preparadas: 8, 8, 2, 4 y 8 candidatos respectivamente. Ninguno fue atribuido falsamente a una decisión Jev.

Jev: el índice contiene reglas, pero no identifica servicio, endpoint ni modelo. No se encontró un adaptador existente. El nuevo almacén seguro está vacío. **Antes de solicitar la clave se necesita el nombre exacto del servicio y su documentación/API oficial, además del modelo que debe utilizarse.**

## Proyecto y evidencias

Proyecto creado desde la aplicación:

`C:\Users\John Benites\AppData\Roaming\cipher-studio\projects\cipher-visuales-15s-auditoria-20261015-1792120257867`

Plan:

`build\local-mix\6078dcf3-cecd-4721-8d3d-d57e831448ee\plan.json` dentro de ese proyecto.

Solicitud y candidatos:

`C:\Users\John Benites\AppData\Roaming\cipher-studio\visuals-library\test-projects\direccion-1792120306278-4995f982\visuals-attempt.json`

Evidencias copiadas en este repositorio:
- `docs/evidence/visuales-20261015/chatgpt-local-attempt.json`.
- `docs/evidence/visuales-20261015/mix-plan.json`.
- `docs/evidence/visuales-20261015/ui-reopen-result.json`.
- `docs/evidence/visuales-20261015/mix-panel.png` (captura parcial del panel visible).
- `docs/evidence/visuales-20261015/secure-result.json`.

El plan guardado acredita Original 0 %, Stock 0 %, Visuales 100 %, 450 cuadros solicitados, cero usados y 450 pendientes. No hay pista de audio: este ensayo no demuestra conservación de audio. No hay video producido para revisar duración, encuadre, continuidad o cuadros negros.

## Comandos y siguiente paso

Abrir el build verificado desde el checkout actual, en PowerShell:

```powershell
Set-Location -LiteralPath 'C:\graphify\_worktrees\cipher-visuales-20261014'
& '.\node_modules\electron\dist\electron.exe' '.tmp-visuals-audit\app'
```

Recompilar sin reemplazar dist/ previo:

```powershell
$env:CIPHER_BUILD_ROOT=Join-Path (Get-Location) '.tmp-visuals-audit\app'
npm run build
```

Cuando el proveedor Jev esté identificado, su contrato implementado y llegue el momento de la llamada real, el mecanismo preparado para ingresar la clave es:

```powershell
powershell -NoProfile -File .\scripts\set-jev-key.ps1
```

No ejecutarlo todavía como prueba de conexión: guarda una credencial, pero el adaptador Jev aún falta. Nunca pegar la clave en el chat.

Pendiente: identificar Jev, implementar/verificar su contrato, ingresar la clave de manera oculta cuando sea necesaria, ejecutar selección real, completar la asociación/render automático, probar montaje completo y exportación desde Cipher, revisar el video y probar conservación de audio con una pista real. Solo después cerrar fases 2 y 3.

---

# Registro histórico anterior — conclusiones superadas por la actualización de arriba

# Visuales: estado real de las fases 1 y 2

Comprobación: 15 de octubre de 2026.

## Resumen

Se instaló la biblioteca persistente de imágenes y una versión nueva con las 40 opciones de plantillas del paquete `cipher-indice-40-plantillas-v1.zip`. Se validaron referencias y dependencias, y se ejecutaron renders con los tres contratos de motor disponibles.

Además, desde la entrada **Visuales** de Cipher se ejecutó un ensayo con Canvas real y respuestas de selección simuladas: tres clips guardados de 3 segundos, reapertura de la escena y edición solo de `clip-01`. Los otros dos archivos de video conservaron sus hashes. La interfaz dice expresamente que la dirección y selección son simuladas.

Las fases 1 y 2 siguen **parcialmente bloqueadas**: no hay cuenta ChatGPT activa, Jev no está identificado ni conectado, y falta un adaptador de búsqueda/descarga de imágenes. No hubo selección real de modelos ni búsqueda o descarga externa. La repetición medida usa el motor y assets locales; no demuestra caché externa.

El build final de TypeScript/Vite terminó correctamente. La prueba de interfaz se ejecutó desde un build aislado previo generado desde este checkout, cargado en `.tmp-cipher-visuals-launch-20261015/dist/index.html`. El último build, con el ajuste de texto y la ruta persistente normalizada, compiló pero no llegó a una ventana verificable; dos intentos mostraron ventanas vacías. Se dejó intacta la instancia anterior del usuario.

## Biblioteca persistente y paquete de plantillas

Biblioteca:

`%APPDATA%\cipher-studio\visuals-library`

| Material | Instalación y validación |
|---|---|
| Imágenes | Versión `resources-2026-10-14.1`: 309 PNG activos, 207 hero-core y 102 support. Hashes del catálogo coincidentes; no se añadieron los 200 maestros ni se duplicó el catálogo activo. |
| Plantillas | Versión `templates-2026-10-14.1`, importada desde el ZIP adjunto. Conserva 40 IDs/opciones, índices, versiones y metadatos. El ZIP trae motores, renderers, presets y recursos; el inventario tuvo 143 entradas y 18 duplicados enlazados sin duplicar datos. |
| Contratos de motores | P01–P10 en `packages/p01-p10`; P17–P35 en `packages/p17-p35`; R01–R28 en `packages/r01-r28`. |
| Dependencias | Se detectó `@napi-rs/canvas@0.1.100` y FFmpeg. No se inventó ni añadió un motor sustituto. |

Se validaron los 40 registros contra referencias, auxiliares y hashes. Hubo renders de representantes de los tres contratos, no una revisión visual completa de las 40 opciones. El puntero previo de imágenes se conservó durante la importación; la biblioteca activa también referencia la nueva versión de plantillas. No se copiaron medios pesados a Git.

## Renders de contrato

Cada muestra fue 1080×1920, 30 fps y 90 frames (3 segundos). FFmpeg decodificó los archivos completos y se inspeccionaron sus previews. Salidas:

`%APPDATA%\cipher-studio\visuals-library\test-projects\contract-smoke-9e5d08d9`

| Plantilla | Contrato | Render |
|---|---|---:|
| P01 | `p-scenes:p01-p10` | 14,353 s |
| P17 | `p-scenes:p17-p35` | 2,818 s |
| R01 | `r-scenes:r01-r28` | 4,400 s |

Esto demuestra que esos contratos producen clips decodificables. No certifica el aspecto ni el render de cada plantilla del paquete.

## Ensayo Canvas desde la interfaz

El panel mostró `Render Canvas real · dirección/selección simuladas`. El proyecto abierto de ensayo, `Visuales ensayo local 2026-10-15`, tenía cero segmentos; por eso el panel usó un fixture separado de tres clips. El fixture no valida la lectura de una transcripción segmentada real.

La escena y el resultado quedaron en:

`%APPDATA%\cipher-studio\visuals-library\test-projects\ensayo-2026-10-15T14-05-46-118Z-1b9e7916`

`visuals-project.json` conserva el guion fixture, IDs, narración, tiempos, formato 9:16, plantilla, recursos, origen simulado y rutas de salida. La secuencia es `sequence-3-clips.mp4`. No incluye narración ni audio de plantilla.

| ID | Plantilla | Recursos del ensayo | Duración |
|---|---|---|---:|
| clip-01 | P01 | 4 imágenes del catálogo activo: H061, H066, S036 y H070 | 3 s |
| clip-02 | P17 | Assets incluidos con la plantilla | 3 s |
| clip-03 | R01 | 1 imagen del catálogo activo: H002 | 3 s |

La escena se reabrió desde el panel. Se cambió solo el texto de `clip-01` a “El crecimiento nace de cada conexión.” Cipher indicó “Guardado. Otros clips intactos: sí.” El hash del clip editado cambió de `B5AE3531B85B35C320840F64B4D1A44A61622E6373A97977D24F1153B381922B` a `A93C934EC900C683B40A65A71F01B624BC04939834D804D28C04BBE3D82BAFE5`. Los hashes antes/después de `clip-02.mp4` son `A3C4ACBABEFA16548824AF9B0EA9DFAA9CA00FA2211D4224947E81F4A384CFB6`; los de `clip-03.mp4` son `134F4C2F7007238CEDA60768AB11D6B30953CB532A70CE910B6688226D052790`. No cambiaron.

FFprobe/FFmpeg validaron los cuatro resultados: los tres clips son H.264 1080×1920 a 30 fps y duran 3,000 s cada uno; la secuencia dura 9,000 s. La decodificación completa terminó sin errores.

En la inspección visual, el clip de crecimiento muestra brote, agua, luz y suelo; el clip de IA muestra un chip; el tercero usa un libro para representar una idea. El texto blanco sobre fondo oscuro se lee en los previews. La tercera metáfora es genérica. Estas observaciones corresponden a selecciones fixture, no a un guion real.

La ventana del ensayo venía de un build aislado previo del checkout y usaba el perfil Electron por defecto. Para acceder al catálogo persistente durante esa prueba, se creó un junction de ensayo:

`%APPDATA%\Electron\visuals-library` → `%APPDATA%\cipher-studio\visuals-library`

La ubicación canónica del ensayo es la ruta de la biblioteca de Cipher indicada arriba. No se modificó `ss` ni otro proyecto preexistente. El código final fija `appData/userData` como `%APPDATA%\cipher-studio` para nuevos inicios normales.

### Abrir la prueba guardada

En Cipher, pulsa **Visuales** y luego **Reabrir ensayo**. El panel vuelve a cargar el manifiesto y los archivos guardados; cada tarjeta mantiene el texto editable y el botón **Aplicar solo a este clip**. La secuencia también está en `sequence-3-clips.mp4` y las escenas individuales en `scenes/clip-01.json`, `scenes/clip-02.json` y `scenes/clip-03.json` dentro de la carpeta de ensayo.

## Estado por componente

| Componente | Estado | Evidencia o bloqueo |
|---|---|---|
| Entrada **Visuales** y panel | Compilados; panel visible en el build aislado de ensayo | Progreso, resultados, errores y edición local; sin selectores manuales de escenas, plantillas o imágenes. La salida final más reciente no llegó a una ventana verificable. |
| Biblioteca de imágenes/plantillas | Instalada y persistente | 309 imágenes y las 40 opciones del paquete. |
| Validación de plantillas | 40 referencias verificadas; 3 contratos con render de prueba | No es una revisión visual completa de las 40 opciones. |
| Canvas y edición | Probados en la interfaz con fixture simulado | Secuencia real, guardado, reapertura y edición localizada; no demuestra selección real de ChatGPT/Jev. |
| Lectura del proyecto temporizado | Código integrado; prueba real pendiente | La orquestación conserva IDs y tiempos. El proyecto abierto en este ensayo tenía 0 segmentos. |
| ChatGPT | Adaptador SIWC presente; sin cuenta activa | Diagnóstico real: 0 perfiles. No se hizo llamada de modelo. |
| Jev | Bloqueado | El índice solo contiene reglas; no da proveedor, modelo, endpoint ni credenciales. No se hizo llamada de Jev ni se sustituyó por DeepSeek. |
| Búsqueda/descarga de imágenes | Bloqueadas | No existe adaptador de búsqueda de imagen para Visuales; Pexels actual busca video. Sin URL, procedencia, archivo descargado o licencia que validar. |
| Caché de búsqueda externa | Pendiente | La repetición local de render/asset no equivale a la caché de descargas externas. |
| Audio, porcentajes y montaje | Sin cambios | La fase 3 no se inició; audio sigue bajo control de Cipher. |

## Pruebas de código

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | Correcto. |
| Build aislado final con `CIPHER_BUILD_ROOT` | Correcto; salida fuera de `dist/` del checkout. |
| `npm run test:director-contract` | 8/8 correctas. |
| `node --experimental-strip-types --test tests/visuals-readiness.test.mjs tests/visuals-orchestrator.test.mjs` | 4/4 correctas; cubren ausencia de cuenta y rechazo de fallback a otro proveedor. |
| `npm run test:director-siwc` | 2/11 correctas; las otras 9 no completaron OAuth al no abrir el navegador o faltar conectividad de red. No demuestra sesión ni llamada real de modelo. |

## Mediciones disponibles

Los tiempos son locales. Las etapas pueden solaparse; no se suman para inventar un total.

| Etapa | Tiempo | Resultado |
|---|---:|---|
| Verificar hashes de 309 PNG | 0,92 s | 309 correctos; cero faltantes, diferencias o firmas PNG inválidas. |
| Instalar/validar las imágenes | 5,85 s | 309 instalados; 200 maestros excluidos; cero errores. |
| Diagnóstico de biblioteca | 0,32 s | 309 imágenes, 40 referencias. |
| Lectura SIWC desde Electron | 2,46 s | 0 perfiles activos; ninguna llamada de modelo. |
| Build final aislado | 8,2 s | Correcto. Un build previo tomó 5,8 s. |
| Suite de contratos | 2,08 s en la primera medición; 2,15 s en la repetición final | 8/8 correctas. |
| Suite visual readiness/orchestrator | 0,19 s | 4/4 correctas; la repetición final necesitó crear primero su directorio temporal. |
| Ensayo simulado desde la interfaz, total frío | 37.190 ms | Selección fixture 9 ms; preparación 35 ms; preview 397 ms; render 19.603 ms; validación inicial 592 ms; guardado 5 ms; repetición local 10.690 ms; secuencia inicial 2.185 ms. |
| Edición localizada de clip-01 | Render 10.326 ms | Actualización de secuencia 1.120 ms y validación 181 ms. No se añadió al tiempo frío. |
| Renderes P01/P17/R01 del smoke de contrato | 14,353 / 2,818 / 4,400 s | Un render por contrato, 3 segundos por clip. |

El ensayo registró cero llamadas a proveedor, cero búsquedas y cero descargas. `10.690 ms` reutiliza motor/assets locales y no es una repetición con caché externa. No hay tiempos de selección real, búsqueda, descarga o validación de archivo descargado.

## Pruebas de aceptación

| Caso | Estado |
|---|---|
| Clip de 3 s con material local | Render y guardado desde Cipher probados; la selección de plantilla/recursos fue simulada. |
| Clip adicional y secuencia automática de tres clips | Tres clips de 3 s y una secuencia decodificable de 9 s generados con selección simulada. |
| Reabrir escena y editar un clip | Probado; solo se re-renderizó clip-01 y los otros dos hashes permanecieron iguales. |
| Faltante, búsqueda real, descarga validada y repetición desde caché | Pendiente por Jev y el proveedor/adaptador de búsqueda de imágenes ausentes. |
| Selección automática real de ChatGPT/Jev desde un proyecto con segmentos | Pendiente por cuenta/proveedor y por falta de prueba sobre un proyecto segmentado. |

El ensayo Canvas es una prueba real del render y persistencia. Las respuestas simuladas no cuentan como selección de ChatGPT/Jev y no completan las fases.

## Acción para desbloquear el resto

1. Iniciar sesión en **Cipher → ajustes del director ChatGPT/SIWC**, activar un perfil con uso de modelos permitido y elegir un modelo disponible. El diagnóstico de hoy devuelve 0 perfiles activos.
2. Indicar y habilitar Jev: proveedor exacto, modelo/versión, endpoint o proceso local, credencial y capacidad para consultar los catálogos locales.
3. Conectar en Cipher una herramienta de búsqueda de **imágenes** que devuelva candidatos reales y permita descargar el elegido; configurar su credencial. El conector Pexels existente es de video y su clave sola no desbloquea Visuales.
4. Abrir el build final desde el checkout con el perfil normal de Cipher y repetir en un proyecto de prueba que ya tenga segmentos temporizados. Medir selección real, búsqueda/descarga y caché externa.

La fase 3 puede empezar cuando la prueba con proveedores reales produzca un clip desde segmentos de Cipher, lo guarde, reabra y permita modificarlo. Las cuotas y el montaje siguen intactos.

## Continuación: navegación, reapertura y validación final (15 de octubre de 2026)

### Checkout y datos preservados

- Checkout comprobado antes de editar: `C:\graphify\_worktrees\cipher-visuales-20261014`, rama `checkpoint/cipher-visuales-start-20261015`, HEAD `02ba6e8e21ec3844bf7c2fbd7e52675809cf6006`.
- Git respondió al ejecutar la inspección de solo lectura con acceso elevado. No se hizo reset, stash, cambio de rama ni limpieza. Por ello no hizo falta crear un respaldo sustituto.
- Los cambios iniciales de `project-state.json` incluían `timelineWeights` `[30,70,0]`, `graphicsPercent` `0`, proveedor `deepseek` y otros valores de estado. Se conservaron fuera del checkpoint. También quedaron fuera `project-state.json.bak` y `project-state.json.before-1b`.
- Los datos siguen en `%APPDATA%\cipher-studio`; la prueba permanece en `visuals-library\test-projects`. No se abrió ni guardó `ss-1792067149186`; su última modificación observada siguió en 15/10/2026 09:58.

### Entrada de Visuales y reapertura del ensayo

- La fila superior del panel lateral izquierdo contiene el botón visible **Visuales** junto a Tendencias, Crear IA, Efectos e Importar. Su acción abre `VisualsStudioPanel`; **Archivo → Estado de Visuales** continúa abriendo solo el diagnóstico.
- El bundle de esta compilación contiene la etiqueta `Visuales`, la acción de prueba automática y el panel. La ventana de escritorio no pudo verificarse porque el runtime de Electron falló al iniciar; por eso no declaro probado el recorrido visual de la interfaz final.
- La lectura de solo entrada encontró rutas absolutas del ensayo bajo el perfil anterior `%APPDATA%\Electron`, aunque la biblioteca canónica está bajo `%APPDATA%\cipher-studio`. `getVisualsDemoState` rechazaba esas rutas. Se añadió una migración acotada que remapea únicamente archivos dentro de la carpeta homónima del ensayo legado; las rutas ajenas se rechazan. Se normalizan también preview y secuencia.
- La reapertura real del manifiesto guardado ahora devuelve los tres clips P01/P17/R01 de 3 segundos y la secuencia desde la ruta canónica. Una prueba específica valida esta migración y el rechazo de rutas fuera del proyecto.
- El manifiesto persistido más reciente registra la edición localizada de `clip-02` (“El foco de la crítica.”), con `otherClipsUnchanged: true`; esto corrige la nota previa que describía `clip-01`. Los hashes actuales observados son: `clip-01` `A93C934EC900C683B40A65A71F01B624BC04939834D804D28C04BBE3D82BAFE5`, `clip-02` `F85169F6581A4E7230FD297125130E6A28D88909499904E6F29B275F334A27EB`, `clip-03` `134F4C2F7007238CEDA60768AB11D6B30953CB532A70CE910B6688226D052790`, secuencia `83F211606BC97025640A03746B2466F7ABBE65C18BBEA0140594DA633A244774`. No se re-renderizó el ensayo real durante esta continuación.

### Compilación, pruebas e inicio de la ventana

| Verificación | Resultado |
|---|---|
| `npx --no-install tsc --noEmit` | Correcto. |
| `npm run build` con `CIPHER_BUILD_ROOT` aislado | Correcto. Bundle final: `C:\Users\John Benites\.codex\visualizations\2026\10\15\01a13e11-d980-7ff2-a34d-dd177b8714eb\cipher-build-final-v2`. Se generaron renderer, main y preload desde este checkout, sin reemplazar `dist` ni el enlace `dist-electron`. |
| `tests/visuals-readiness.test.mjs`, `tests/visuals-orchestrator.test.mjs`, `tests/visuals-demo-state.test.mjs` | 6/6 correctas. Incluyen bloqueo sin cuenta ChatGPT, rechazo de fallback, disponibilidad y límites de rutas del ensayo. |
| `npm run test:director-contract` | 8/8 correctas. |
| `npm run test:project-location` | 2/2 correctas. |
| Inspección del manifiesto del ensayo guardado | Reapertura directa correcta; 3 escenas, secuencia y edición persistida de `clip-02`; intactos declarados como verdaderos. |
| Ventana de Cipher del build final | No abrió. No había ventana previa de Cipher. El `node_modules` de este checkout es un junction a `C:\graphify\_worktrees\cipher-v1-vibes-engine-20261012\node_modules`; el runtime `electron.exe --version` y los lanzamientos del bundle terminaron con `-2147483645` (`0x80000003`, breakpoint). No se produjo ventana ni salida en los logs stdout/stderr o Chromium. No se abrió la instalación antigua. |

Advertencias no bloqueantes del build: API CJS de Vite obsoleta y dos módulos de dirección que aparecen importados estática y dinámicamente. El intento de `npm run dev -- --cacheDir ...` no inició el servidor: Vite 5 respondió `Unknown option --cacheDir`. No se cambió la configuración ni se instaló nada.

### Estado actual de conexiones y faltantes

- **ChatGPT:** el último diagnóstico funcional consignado en este informe devolvió 0 perfiles activos. En esta continuación no se pudo volver a consultar el almacén desde Electron porque el runtime falló. `profile-store.bin` no cambió desde 14/10/2026 23:32; esto no sustituye una nueva lectura descifrada. Tras reparar el runtime, se requiere conectar una cuenta ChatGPT en Cipher y habilitar el permiso de uso del plan.
- **Jev:** `indice-jev.json` solo declara `catalogVersion`, `rules` y `templates`; no contiene campos `provider` ni `model`. No existe adaptador confirmado. Hace falta el proveedor, modelo/versión, endpoint o proceso local y credencial de Jev.
- **Búsqueda de imágenes:** Cipher no tiene adaptador de búsqueda/descarga de imágenes. Los conectores disponibles en este flujo son para video; Pexels, Pixabay y Coverr no tienen credenciales configuradas en el entorno de esta sesión. No se simularon consultas ni descargas.
- No se hicieron llamadas reales a modelos, búsquedas externas, descargas ni caché externa. El ensayo Canvas guardado continúa siendo simulado en dirección/selección.
- No se tocaron cuotas, planificador, montaje ni audio. La fase 3 sigue pendiente.

### Cómo abrir Visuales y continuar

Con un runtime Electron funcional y la compilación iniciando desde este checkout, abre Cipher y pulsa **Visuales** en la fila superior del panel izquierdo. Ahí están el flujo automático con proveedores conectados, el diagnóstico, **Reabrir ensayo** y la edición localizada. La ruta **Archivo → Estado de Visuales** abre únicamente el diagnóstico.

Antes de la fase 3 queda pendiente reparar o reponer el runtime Electron al que apunta `node_modules`, abrir la interfaz final y comprobar el botón/panel en la ventana. Luego conectar ChatGPT, identificar y conectar Jev y añadir una herramienta real de búsqueda/descarga de imágenes. La prueba con proveedores reales debe usar un proyecto de prueba que ya tenga segmentos; no debe tocar `ss`.
